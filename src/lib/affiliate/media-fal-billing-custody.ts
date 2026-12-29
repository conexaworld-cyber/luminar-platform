import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  describeFalBillingLookup, inspectFalBillingCapture, parseFalBillingContext, falBillingCaptureLimits,
  type FalBillingCapture,
} from "./media-fal-billing-evidence";

const sha256=(value:string|Uint8Array)=>createHash("sha256").update(value).digest("hex");
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const readIdSchema=z.string().uuid();
const {maxPages,maxPageBytes}=falBillingCaptureLimits;
const pageSchema=z.object({
  cursor:z.string().regex(/^[A-Za-z0-9_+/=-]{1,1024}$/).nullable(),
  sha256:digest,byteLength:z.number().int().min(1).max(maxPageBytes),
}).strict();
const manifestSchema=z.object({
  version:z.literal(1),readId:readIdSchema,context:z.unknown(),
  outcome:z.enum(["candidate","no_billing_event"]),pages:z.array(pageSchema).min(1).max(maxPages),
}).strict();
export type FalBillingCustodyEnvelope=Readonly<{manifest:string;captureSha256:string;pagesHex:readonly string[]}>;

// Only intact, complete captures (including explicit no-event evidence) are
// eligible for custody. No raw source is declared authenticated. The bytes
// are stored verbatim, not reconstructed from parsed or rounded JSON.
export function prepareFalBillingCustody(readId:unknown,rawContext:unknown,pages:readonly FalBillingCapture[]):FalBillingCustodyEnvelope|null {
  const id=readIdSchema.safeParse(readId),context=parseFalBillingContext(rawContext);
  if(!id.success||!context||!Array.isArray(pages)||pages.length<1||pages.length>maxPages)return null;
  const snapshots:FalBillingCapture[]=[];
  for(const page of pages){
    if(!page||!(page.body instanceof Uint8Array)||page.body.byteLength<1||page.body.byteLength>maxPageBytes)return null;
    snapshots.push({requestUrl:page.requestUrl,requestedCursor:page.requestedCursor,body:Uint8Array.from(page.body)});
  }
  const inspected=inspectFalBillingCapture(context,context.billingScopeSha256,snapshots);
  if(inspected.kind!=="candidate"&&inspected.reason!=="no_billing_event")return null;
  const manifest=JSON.stringify({version:1,readId:id.data,context,
    outcome:inspected.kind==="candidate"?"candidate":"no_billing_event",
    pages:snapshots.map(p=>({cursor:p.requestedCursor,sha256:sha256(p.body),byteLength:p.body.byteLength}))});
  return Object.freeze({manifest,captureSha256:sha256(manifest),
    pagesHex:Object.freeze(snapshots.map(p=>Buffer.from(p.body).toString("hex")))});
}

// Re-analysis of a private stored envelope. Compare against the independent
// persisted digest and read context (not just self-supplied manifest fields).
// Never returns raw bytes, cursor, provider response body or authenticated cost.
export function verifyFalBillingCustody(raw:unknown,expectedReadId:unknown,expectedContext:unknown,expectedDigest:unknown){
  const invalid={kind:"unconfirmed" as const,reason:"custody_unconfirmed" as const,sourceAuthenticated:false as const,canRecordReview:false as const};
  const id=readIdSchema.safeParse(expectedReadId),ctx=parseFalBillingContext(expectedContext);
  const expected=digest.safeParse(expectedDigest);
  if(!id.success||!ctx||!expected.success||!raw||typeof raw!=="object")return invalid;
  const envelope=raw as Partial<FalBillingCustodyEnvelope>;
  if(typeof envelope.manifest!=="string"||envelope.manifest.length>65536||
    envelope.captureSha256!==expected.data||sha256(envelope.manifest)!==expected.data||
    !Array.isArray(envelope.pagesHex)||envelope.pagesHex.length<1||envelope.pagesHex.length>maxPages)return invalid;
  let parsed:z.infer<typeof manifestSchema>;
  try {parsed=manifestSchema.parse(JSON.parse(envelope.manifest));}catch{return invalid;}
  if(parsed.readId!==id.data||parsed.pages.length!==envelope.pagesHex.length)return invalid;
  const captures:FalBillingCapture[]=[];
  for(let i=0;i<parsed.pages.length;i++){
    const meta=parsed.pages[i],hex=envelope.pagesHex[i];
    if(typeof hex!=="string"||hex.length!==meta.byteLength*2||!/^[a-f0-9]+$/.test(hex))return invalid;
    const bytes=Buffer.from(hex,"hex"),lookup=describeFalBillingLookup(ctx,meta.cursor);
    if(!lookup||sha256(bytes)!==meta.sha256)return invalid;
    captures.push({requestUrl:lookup.url,requestedCursor:meta.cursor,body:bytes});
  }
  // Canonical reconstruction binds context, read id, outcome, page order and
  // exact byte digests, and rejects duplicate/extra manifest fields.
  const rebuilt=prepareFalBillingCustody(id.data,ctx,captures);
  if(!rebuilt||rebuilt.manifest!==envelope.manifest||rebuilt.captureSha256!==expected.data)return invalid;
  return {kind:"verified_custody" as const,captureSha256:expected.data,
    evidence:inspectFalBillingCapture(ctx,ctx.billingScopeSha256,captures),
    sourceAuthenticated:false as const,canRecordReview:false as const};
}
