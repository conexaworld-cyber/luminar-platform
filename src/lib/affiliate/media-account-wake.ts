import "server-only";
import { z } from "zod";
import { runAccountVideoDispatchTick } from "./media-account-dispatch";

const user=z.string().uuid().transform(value=>value.toLowerCase());
const wakeSchema=z.object({kind:z.literal("account-video-wake"),version:z.literal(1),userId:user}).strict();
type Wake=z.infer<typeof wakeSchema>;
type WakePublisher=Readonly<{
  // Acknowledge durable acceptance of an independent invocation, NOT worker
  // completion. An uncertain/late response may have accepted the same wake.
  publish:(wake:Wake,signal:AbortSignal)=>Promise<unknown>;
}>;
type RepairPorts=WakePublisher & Readonly<{listDueAccounts:(after:string|null,limit:number)=>Promise<unknown>}>;
type TickPorts=Parameters<typeof runAccountVideoDispatchTick>[1];
const pageSize=100;
const ackDeadlineMs=5_000;

async function publishWake(userId:string,ports:WakePublisher):Promise<boolean>{
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const deadline=new Promise<boolean>(resolve=>{
      timer=setTimeout(()=>{resolve(false);controller.abort();},ackDeadlineMs);
    });
    // Catch synchronous and late rejections, even after the deadline wins.
    const accepted=Promise.resolve().then(()=>ports.publish({kind:"account-video-wake",version:1,userId},controller.signal))
      .then(value=>value===true,()=>false);
    return await Promise.race([accepted,deadline]);
  }finally{clearTimeout(timer);}
}

// Call only after confirmed durable reservation, with the server-derived
// account UUID. No job/token/credits/prompt/credentials appear in the wake.
// A failed wake cannot undo a reservation or authorize provider submission.
// The reserved row remains discoverable until a claim commits.
export async function publishAccountVideoWake(rawUser:unknown,ports:WakePublisher):Promise<{
  kind:"invalid_account"|"acknowledged"|"unconfirmed";
}>{
  const actor=user.safeParse(rawUser);
  if(!actor.success)return {kind:"invalid_account"};
  return {kind:await publishWake(actor.data,ports)?"acknowledged":"unconfirmed"};
}

// Trusted consumer only: schema validation is not authentication. The future
// transport must authenticate the caller and derive/authorize account scope.
// No route, timer registration, provider transport or scheduler is enabled.
export async function consumeAccountVideoWake(raw:unknown,ports:TickPorts){
  const wake=wakeSchema.safeParse(raw);
  if(!wake.success)return {kind:"invalid_wake" as const,attempted:0,bound:0,deferred:0};
  return runAccountVideoDispatchTick(wake.data.userId,ports);
}

// Optional repair page; normal direct wakes do not depend on this scan.
// Fan out independent publications, wait only for bounded transport ACKs,
// never for generation completion. Failed ACKs are rediscovered on later
// sweeps if still reserved. A late duplicate is safe at the durable claim.
// The trusted caller must keep scanning with nextAfter, then start a fresh
// sweep from null; no persistent runtime or automatic retry is installed.
export async function repairAccountVideoWakesPage(rawAfter:unknown,ports:RepairPorts):Promise<{
  kind:"invalid_cursor"|"unavailable"|"completed";
  nextAfter:string|null;sweepComplete:boolean;attempted:number;acknowledged:number;unconfirmed:number;
}>{
  const cursor=user.nullable().safeParse(rawAfter);
  const blank={nextAfter:null,sweepComplete:false,attempted:0,acknowledged:0,unconfirmed:0};
  if(!cursor.success)return {kind:"invalid_cursor",...blank};
  let accounts:string[];
  try{
    accounts=z.array(user).max(pageSize).parse(await ports.listDueAccounts(cursor.data,pageSize));
    if(accounts.some((id,i)=>i===0?cursor.data!==null&&id<=cursor.data:id<=accounts[i-1]))
      return {kind:"unavailable",...blank,nextAfter:cursor.data};
  }catch{return {kind:"unavailable",...blank,nextAfter:cursor.data};}
  const outcomes=await Promise.all(accounts.map(id=>publishWake(id,ports)));
  const acknowledged=outcomes.filter(Boolean).length;
  const sweepComplete=accounts.length<pageSize;
  return {kind:"completed",nextAfter:sweepComplete?null:accounts[accounts.length-1],sweepComplete,
    attempted:accounts.length,acknowledged,unconfirmed:accounts.length-acknowledged};
}
