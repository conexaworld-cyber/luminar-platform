import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

// Offline processor only. Never fetches, loads credentials, writes the DB,
// issues grants, or treats operator-provided captures as authenticated data.
const endpointByProvider = {
  "fal-minimax-h3-max": "minimax/h3-max/text-to-video",
  "fal-flux-schnell": "fal-ai/flux/schnell",
} as const;
const billingUrl = "https://api.fal.ai/v1/models/billing-events";
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const cursorSchema = z.string().regex(/^[A-Za-z0-9_+/=-]{1,1024}$/);
const utc = z.iso.datetime({precision: 0});
const contextSchema = z.object({
  jobKey: sha, requestSha256: sha, billingScopeSha256: sha,
  provider: z.enum(["fal-minimax-h3-max", "fal-flux-schnell"]),
  requestId: z.string().regex(/^[A-Za-z0-9_-]{1,160}$/),
  start: utc, end: utc,
  maximumMicros: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict().superRefine((c, issue) => {
  if (c.provider === "fal-flux-schnell" && !z.string().uuid().safeParse(c.requestId).success)
    issue.addIssue({code:"custom", message:"invalid image request identity"});
  const duration = Date.parse(c.end) - Date.parse(c.start);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 90*86400000)
    issue.addIssue({code:"custom", message:"invalid billing window"});
});

export type FalBillingContext = Readonly<z.infer<typeof contextSchema>>;
type Context = FalBillingContext;
export const falBillingCaptureLimits = Object.freeze({maxPages:20,maxPageBytes:64*1024,maxRows:100});
const {maxPages,maxPageBytes,maxRows}=falBillingCaptureLimits;
export function parseFalBillingContext(raw:unknown):Context|null {
  const parsed=contextSchema.safeParse(raw);
  return parsed.success?Object.freeze(parsed.data):null;
}
const maxMicros = BigInt(Number.MAX_SAFE_INTEGER);
const thousand = BigInt(1000);
const hash = (data: Uint8Array|string) => createHash("sha256").update(data).digest("hex");

function lookup(c: Context, cursor: string|null) {
  const url = new URL(billingUrl);
  url.searchParams.set("source", "billed");
  url.searchParams.set("request_id", c.requestId);
  url.searchParams.set("endpoint_id", endpointByProvider[c.provider]);
  url.searchParams.set("start", c.start);
  url.searchParams.set("end", c.end);
  url.searchParams.set("limit", String(maxRows));
  if (cursor !== null) url.searchParams.set("cursor", cursor);
  return {method:"GET" as const, url:url.toString()};
}

// This descriptor contains no credential and does not perform the request.
// Always obtain context from a previously persisted, exact dispatch record.
export function describeFalBillingLookup(rawContext: unknown, rawCursor: unknown = null) {
  const c = contextSchema.safeParse(rawContext);
  const cursor = cursorSchema.nullable().safeParse(rawCursor);
  return c.success && cursor.success ? lookup(c.data, cursor.data) : null;
}

// JSON.parse converts large integer/decimal tokens to binary floats and
// silently accepts duplicate object members. Neither is safe for billing.
// A bounded JSON reader retains the original numeric lexemes, delegates
// string escape decoding to JSON.parse and rejects duplicate decoded keys.
class ExactNumber {
  constructor(readonly lexeme: string) {}
}
export function strictJson(text: string): unknown {
  let pos = 0, nodes = 0;
  const number = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
  const fail = (): never => { throw new Error("invalid billing JSON"); };
  function whitespace() { while (pos < text.length && /[ \t\r\n]/.test(text[pos])) pos++; }
  function string(): string {
    if (text[pos] !== '"') return fail();
    const start = pos++;
    while (pos < text.length) {
      const ch = text[pos++];
      if (ch === "\\") { pos++; continue; }
      if (ch === '"') return JSON.parse(text.slice(start, pos)) as string;
    }
    return fail();
  }
  function value(depth: number): unknown {
    if (++nodes > 10000 || depth > 16) return fail();
    whitespace();
    const ch = text[pos];
    if (ch === '"') return string();
    if (ch === "{") {
      pos++; whitespace();
      const obj: Record<string, unknown> = Object.create(null);
      if (text[pos] === "}") { pos++; return obj; }
      for (;;) {
        whitespace(); const key = string();
        if (Object.hasOwn(obj, key)) return fail();
        whitespace(); if (text[pos++] !== ":") return fail();
        obj[key] = value(depth+1);
        whitespace(); const sep = text[pos++];
        if (sep === "}") return obj;
        if (sep !== ",") return fail();
      }
    }
    if (ch === "[") {
      pos++; whitespace(); const list: unknown[] = [];
      if (text[pos] === "]") { pos++; return list; }
      for (;;) {
        list.push(value(depth+1));
        whitespace(); const sep = text[pos++];
        if (sep === "]") return list;
        if (sep !== ",") return fail();
      }
    }
    for (const [literal, result] of [["true",true],["false",false],["null",null]] as const) {
      if (text.startsWith(literal,pos)) { pos+=literal.length; return result; }
    }
    number.lastIndex=pos;
    const raw=number.exec(text)?.[0];
    if (!raw || raw.length>80) return fail();
    pos+=raw.length; return new ExactNumber(raw);
  }
  const parsed=value(0); whitespace();
  if (pos !== text.length) return fail();
  return parsed;
}

const record = (data: unknown): data is Record<string,unknown> =>
  typeof data === "object" && data !== null && Object.getPrototypeOf(data) === null;
const literalNumber = (data: unknown) => data instanceof ExactNumber ? data.lexeme : null;

// Compare the redundant USD total and integer nano-USD value without float
// arithmetic. Reject a decimal that cannot be expressed in whole nano-USD.
function dollarNanos(raw: unknown): bigint|null {
  const literal = literalNumber(raw);
  const parts = literal?.match(/^(0|[1-9][0-9]*)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/);
  if (!parts) return null;
  const fraction=parts[2]??"";
  const exponent=Number(parts[3]??"0");
  if (!Number.isSafeInteger(exponent)||Math.abs(exponent)>30) return null;
  const coefficient=BigInt(parts[1]+fraction);
  const shift=9+exponent-fraction.length;
  if (shift>=0) return coefficient*BigInt(10)**BigInt(shift);
  const divisor=BigInt(10)**BigInt(-shift);
  return coefficient%divisor===BigInt(0) ? coefficient/divisor : null;
}

function eventNanos(row: Record<string,unknown>, context: Context): bigint|null {
  if (row.request_id!==context.requestId || row.endpoint_id!==endpointByProvider[context.provider]) return null;
  // UTC and offsets are accepted only if the timestamp represents a valid
  // date in the exact half-open window. No timestamp similarity matching.
  if (!z.iso.datetime({offset:true}).safeParse(row.timestamp).success) return null;
  const stamp=Date.parse(row.timestamp as string);
  if (!Number.isFinite(stamp)||stamp<Date.parse(context.start)||stamp>=Date.parse(context.end)) return null;
  const raw=literalNumber(row.cost_estimate_nano_usd);
  if (!raw || !/^(0|[1-9][0-9]{0,18})$/.test(raw)) return null;
  const nanos=BigInt(raw);
  if (nanos>maxMicros*thousand || dollarNanos(row.cost_total)!==nanos) return null;
  // If currency appears in an extended provider representation, fail closed
  // for anything other than USD (the documented feed is USD).
  if (Object.hasOwn(row,"currency") && row.currency!=="USD") return null;
  return nanos;
}

type PageResult = {kind:"invalid";reason:"invalid_capture"|"incomplete_pagination"|"invalid_event"}
  | {kind:"page";nextCursor:string|null;values:bigint[]};
function parsePage(bytes:Uint8Array,c:Context):PageResult {
  if(bytes.byteLength<1||bytes.byteLength>maxPageBytes)return {kind:"invalid",reason:"invalid_capture"};
  let page:unknown;
  try {page=strictJson(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes));}
  catch {return {kind:"invalid",reason:"invalid_capture"};}
  if(!record(page)||!Array.isArray(page.billing_events)||page.billing_events.length>maxRows
    ||typeof page.has_more!=="boolean"||!cursorSchema.nullable().safeParse(page.next_cursor).success
    ||page.has_more!==(page.next_cursor!==null))return {kind:"invalid",reason:"incomplete_pagination"};
  const values:bigint[]=[];
  for(const row of page.billing_events as unknown[]){
    const value=record(row)?eventNanos(row,c):null;
    if(value===null)return {kind:"invalid",reason:"invalid_event"};
    values.push(value);
  }
  return {kind:"page",nextCursor:page.next_cursor as string|null,values};
}

// Transport may inspect one page without taking its cursor from an untrusted
// JSON.parse or relying on an incomplete capture as final financial evidence.
export function describeFalBillingPage(rawContext:unknown,bytes:Uint8Array) {
  const context=parseFalBillingContext(rawContext);
  if(!context||!(bytes instanceof Uint8Array))return {kind:"invalid" as const,reason:"invalid_capture" as const};
  const page=parsePage(bytes,context);
  return page.kind==="invalid"?page:{kind:"page" as const,nextCursor:page.nextCursor,eventCount:page.values.length};
}

export type FalBillingCapture = Readonly<{
  requestUrl:string;
  requestedCursor:string|null;
  body:Uint8Array;
}>;
type InvalidReason = "invalid_context"|"inactive_scope"|"invalid_capture"|"incomplete_pagination"|"invalid_event"|"ambiguous_events";
type BillingResult =
  | Readonly<{kind:"unconfirmed"; reason:InvalidReason|"no_billing_event"; sourceAuthenticated:false; canRecordReview:false}>
  | Readonly<{kind:"candidate"; jobKey:string; provider:Context["provider"]; requestId:string; requestSha256:string;
    chargeRefSha256:string; evidenceSha256:string; pageSha256:readonly string[];
    reportedNanoUsd:string; exactReportedMicros:number|null; ceilingMicros:number; maximumMicros:number;
    aboveCap:boolean; sourceAuthenticated:false; canRecordReview:false; precisionReviewRequired:boolean}>;

function unconfirmed(reason: InvalidReason|"no_billing_event"): BillingResult {
  return {kind:"unconfirmed",reason,sourceAuthenticated:false,canRecordReview:false};
}

// Only a complete, exact, single-event capture is a candidate for a later
// independently authenticated operator review. A scope digest is an
// assertion from the operator, NOT proof of authenticated provider identity.
export function inspectFalBillingCapture(rawContext: unknown, rawObservedScope: unknown, rawPages: unknown): BillingResult {
  const parsed=contextSchema.safeParse(rawContext);
  if (!parsed.success) return unconfirmed("invalid_context");
  const c=parsed.data;
  if (rawObservedScope!==c.billingScopeSha256) return unconfirmed("inactive_scope");
  if (!Array.isArray(rawPages)||rawPages.length<1||rawPages.length>maxPages)
    return unconfirmed("invalid_capture");
  let cursor: string|null=null;
  let nanos: bigint|null=null;
  const seen=new Set<string>(), digests:string[]=[];
  for (let index=0;index<rawPages.length;index++) {
    const capture=rawPages[index] as Partial<FalBillingCapture>|null;
    if (!capture||typeof capture!=="object"||capture.requestedCursor!==cursor||capture.requestUrl!==lookup(c,cursor).url
      || !(capture.body instanceof Uint8Array)||capture.body.byteLength<1||capture.body.byteLength>maxPageBytes)
      return unconfirmed("invalid_capture");
    const bytes=Uint8Array.from(capture.body);
    const page=parsePage(bytes,c);
    if(page.kind==="invalid")return unconfirmed(page.reason);
    for (const value of page.values) {
      if (nanos!==null) return unconfirmed("ambiguous_events"); // no inference from duplicate/multiple lines
      nanos=value;
    }
    digests.push(hash(bytes));
    const next=page.nextCursor;
    if (next!==null) {
      if (seen.has(next)||page.values.length===0||index===rawPages.length-1) return unconfirmed("incomplete_pagination");
      seen.add(next);
    } else if (index!==rawPages.length-1) return unconfirmed("incomplete_pagination");
    cursor=next;
  }
  if (nanos===null) return unconfirmed("no_billing_event");
  const exact=nanos%thousand===BigInt(0);
  // Round only the prudential budget comparison upward, never the reviewed
  // cost itself. The existing SQL review contract takes integer micro-USD.
  const ceilingMicros=Number((nanos+thousand-BigInt(1))/thousand);
  return {
    kind:"candidate",jobKey:c.jobKey,provider:c.provider,requestId:c.requestId,requestSha256:c.requestSha256,
    chargeRefSha256:hash(JSON.stringify(["fal:billed:request:v1",c.requestId])),
    evidenceSha256:hash(JSON.stringify(["fal:billed:capture:v1",c.jobKey,c.requestSha256,c.billingScopeSha256,
      c.provider,c.requestId,c.start,c.end,c.maximumMicros,digests])),
    pageSha256:digests,reportedNanoUsd:nanos.toString(),exactReportedMicros:exact?ceilingMicros:null,ceilingMicros,
    maximumMicros:c.maximumMicros,aboveCap:nanos>BigInt(c.maximumMicros)*thousand,
    sourceAuthenticated:false,canRecordReview:false,precisionReviewRequired:!exact,
  };
}
