import "server-only";
import { createHash } from "node:crypto";
import { lstat, open, realpath } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

const provider = z.enum(["grok-imagine-video-1.5-lite","fal-minimax-h3-max"]);
type Provider=z.infer<typeof provider>;
const spec=z.object({
  pilotId:z.string().uuid(),
  providers:z.array(provider).min(1).max(2).refine(p=>new Set(p).size===p.length),
  budgetCents:z.number().int().min(1).max(200),
}).strict();
const rates:Record<Provider,number>={"grok-imagine-video-1.5-lite":2,"fal-minimax-h3-max":5};
const fixture="Vídeo publicitário fictício de uma garrafa de água genérica sem marca, sobre mesa clara, fundo neutro, movimento de câmera suave. Sem pessoas, logos, texto ou alegações comerciais.";
const priceDate="2026-12-22";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
type Plan=z.infer<typeof spec>;
function requestFor(p:Provider) {
  return p==="grok-imagine-video-1.5-lite"?{
    url:"https://api.grok.com/v1/videos/generations",body:{model:p,prompt:fixture,duration:8,aspect_ratio:"9:16",resolution:"480p",generate_audio:false},
  }:{
    url:"https://queue.fal.run/minimax/h3-max/text-to-video",body:{prompt:fixture,duration:8,aspect_ratio:"9:16",resolution:"480P",generate_audio:false,
      enable_safety_checker:true,prompt_expansion_mode:"disabled",sync_mode:false},
  };
}
function planned(s:Plan) {
  const items=s.providers.map(p=>({provider:p,estimatedCents:rates[p]*8,
    // Admission allowance uses 15s instead of requested 8s. Not a cap
    // on the provider invoice, taxes, retries or price changes.
    allowanceCents:rates[p]*15,request:requestFor(p)}));
  const estimatedCents=items.reduce((n,x)=>n+x.estimatedCents,0);
  const allowanceCents=items.reduce((n,x)=>n+x.allowanceCents,0);
  return {pilotId:s.pilotId,priceDate,budgetCents:s.budgetCents,estimatedCents,allowanceCents,
    withinAllowance:allowanceCents<=s.budgetCents,items};
}
export function planSyntheticVideoPilot(input:unknown) {
  return planned(spec.parse(input));
}
type Item=ReturnType<typeof planned>["items"][number];
const receiptId=z.string().regex(/^[A-Za-z0-9_-]{1,160}$/);
const approval=z.object({
  pilotId:z.string().uuid(),budgetCents:z.number().int().min(1).max(200),
  // Hypothetical budget only. This is not real spending authorization.
  priceReviewedOn:z.literal(priceDate),mode:z.literal("simulation_only"),
}).strict();
type Journal=Readonly<{
  start:(pilotId:string,planDigest:string)=>Promise<unknown>;
  claim:(pilotId:string,provider:Provider,intentDigest:string)=>Promise<unknown>;
  bind:(pilotId:string,provider:Provider,intentDigest:string,requestId:string)=>Promise<unknown>;
}>;
type Ports=Readonly<{
  journal:Journal;
  // Synthetic simulator only. No HTTP implementation or default credentials.
  // A future live pilot requires a separate audited, approved adapter.
  simulateSubmit:(item:Item)=>Promise<unknown>;
}>;
type Attempt={provider:Provider;state:"bound"|"held"|"not_attempted"};
export async function runSyntheticVideoPilot(raw:unknown,rawApproval:unknown,ports:Ports):Promise<{kind:"blocked"|"recorded"|"held";attempts:Attempt[]}> {
  const parsed=spec.safeParse(raw),approved=approval.safeParse(rawApproval);
  if(!parsed.success||!approved.success) return {kind:"blocked",attempts:[]};
  const plan=planned(parsed.data),a=approved.data;
  if(!plan.withinAllowance||a.pilotId!==plan.pilotId||a.budgetCents!==plan.budgetCents)
    return {kind:"blocked",attempts:[]};
  const attempts:Attempt[]=[];
  const planDigest=hash(JSON.stringify(["luminar-video-pilot-plan-v1",plan,a]));
  try {
    if(await ports.journal.start(plan.pilotId,planDigest)!==true) throw new Error("held");
  } catch {
    return {kind:"held",attempts:plan.items.map(i=>({provider:i.provider,state:"not_attempted"}))};
  }
  for(const item of plan.items) {
    const intentDigest=hash(JSON.stringify(["luminar-video-pilot-v1",plan.pilotId,plan.priceDate,
      plan.budgetCents,plan.items.map(i=>i.provider),item,a]));
    try {
      if(await ports.journal.claim(plan.pilotId,item.provider,intentDigest)!==true) throw new Error("held");
      const result=z.object({request_id:receiptId}).parse(await ports.simulateSubmit(item));
      if(await ports.journal.bind(plan.pilotId,item.provider,intentDigest,result.request_id)!==true) throw new Error("held");
      attempts.push({provider:item.provider,state:"bound"});
    } catch {
      attempts.push({provider:item.provider,state:"held"});
      // Stop the entire pilot: no next engine, resend or implicit fallback.
      for(const remaining of plan.items.slice(attempts.length)) attempts.push({provider:remaining.provider,state:"not_attempted"});
      return {kind:"held",attempts};
    }
  }
  return {kind:"recorded",attempts};
}

// Local operator-owned private directory on Linux, not a distributed lock.
// A durable exclusive intent file is never deleted/replaced by this module;
// even an incomplete write is a hold. Receipt is separate and immutable.
// Use one canonical directory for the pilot, never reset it to retry.
export async function createLocalPilotJournal(directory:string):Promise<Journal> {
  const stat=await lstat(directory);
  if(process.platform!=="linux"||!stat.isDirectory()||stat.isSymbolicLink()||(stat.mode&0o077)!==0||
     stat.uid!==process.getuid?.()) throw new Error("Private Linux pilot directory required");
  const root=await realpath(directory);
  const digest=z.string().regex(/^[a-f0-9]{64}$/);
  function location(pilotId:string,p:Provider,kind:string) {
    return join(root,z.string().uuid().parse(pilotId)+"-"+provider.parse(p)+"."+kind+".json");
  }
  async function append(path:string,data:object) {
    const file=await open(path,"wx",0o600);
    try { await file.writeFile(JSON.stringify(data)+"\n","utf8"); await file.sync(); }
    finally { await file.close(); }
    const dir=await open(root,"r");
    try { await dir.sync(); } finally { await dir.close(); }
  }
  return {
    async start(pilotId,planDigest) {
      try {
        const id=z.string().uuid().parse(pilotId);
        await append(join(root,id+".plan.json"),{pilotId:id,planDigest:digest.parse(planDigest)}); return true;
      } catch { return false; }
    },
    async claim(pilotId,p,intentDigest) {
      try { await append(location(pilotId,p,"intent"),{pilotId,provider:p,intentDigest:digest.parse(intentDigest)}); return true; }
      catch { return false; }
    },
    async bind(pilotId,p,intentDigest,requestId) {
      // Bound receipt is only accepted for an existing exact immutable intent.
      try {
        const intent=await open(location(pilotId,p,"intent"),"r");
        let raw:unknown;
        try {
          if((await intent.stat()).size>4096) return false;
          raw=JSON.parse(await intent.readFile("utf8"));
        } finally { await intent.close(); }
        const expected=z.object({pilotId:z.literal(pilotId),provider:z.literal(p),intentDigest:z.literal(digest.parse(intentDigest))}).strict();
        if(!expected.safeParse(raw).success) return false;
        await append(location(pilotId,p,"receipt"),{pilotId,provider:p,intentDigest,requestId:receiptId.parse(requestId)});
        return true;
      } catch { return false; }
    },
  };
}
