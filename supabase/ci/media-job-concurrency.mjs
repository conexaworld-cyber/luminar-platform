// CI-only independent PostgreSQL connections. Never use a hosted connection.
import assert from "node:assert/strict";
import { exerciseMediaLibraryBrowser } from "./media-library-browser.mjs";
import { execFileSync, execFile, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { canonicalStudioPilotBudget } from "../../scripts/studio-pilot-budget.mjs";

assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.LUMINAR_DISPOSABLE_DB,"yes");
const project="luminar-platform-ci";
assert.equal(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id,project);
const env=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
const api=env.split("\n").find(line=>line.startsWith("API_URL="))?.slice(8).replace(/^"|"$/g,"");
assert.ok(["http://127.0.0.1:54321","http://localhost:54321"].includes(api),"local API required");
const args=["exec","-i","supabase_db_"+project,"psql","-XqAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-v","VERBOSITY=verbose"];
function fixture(sql){
  return execFileSync("docker",args,{input:sql,encoding:"utf8",timeout:30000}).trim();
}
assert.equal(fixture("select to_regnamespace('luminar_media_internal') is null"),"t","proposal must not be installed");
fixture("begin;\n"+readFileSync("supabase/proposals/media_generation_jobs.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_generation_queue.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_generation_registry.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_pilot_budget.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_generation_storage.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_generation_settlement.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_generation_library.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_generation_recovery.sql","utf8")+"\n"+readFileSync("supabase/proposals/media_recovery_admission.sql","utf8")+"\ncommit;");

assert.equal(fixture("select luminar_media_internal.set_recovery_execution_mode('disabled','legacy')"),"t");

// Create the owner through local Auth, not by hand in auth.users.
const value=key=>env.split("\n").find(line=>line.startsWith(key+"="))?.slice(key.length+1).replace(/^"|"$/g,"");
const adminKey=value("SECRET_KEY") || value("SERVICE_ROLE_KEY");
const anonKey=value("ANON_KEY") || value("PUBLISHABLE_KEY");
assert.ok(adminKey && anonKey,"local Auth keys required");
const adminHeaders={apikey:adminKey,...(!adminKey.startsWith("sb_secret_")?{Authorization:"Bearer "+adminKey}:{})};
async function authRequest(path,headers,body){
  const response=await fetch(api+path,{method:"POST",redirect:"error",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body)});
  assert.ok(response.ok,"Local Auth "+path+" HTTP "+response.status);
  return response.json();
}
const credentials={email:"media-"+randomUUID()+"@example.com",password:randomUUID()+"Aa1!"};
const owner=await authRequest("/auth/v1/admin/users",adminHeaders,{...credentials,email_confirm:true});
function uuid(id){
  assert.ok(typeof id==="string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id),"invalid fixture UUID");
  return id;
}
const user=uuid(owner.id);
async function signIn(){
  const session=await authRequest("/auth/v1/token?grant_type=password",{apikey:anonKey},credentials);
  assert.ok(session.access_token && session.user.id===user && session.user.email_confirmed_at,"confirmed owner session required");
  // Decode only to locate the real session row in this isolated DB; not authorization.
  const claims=JSON.parse(Buffer.from(session.access_token.split(".")[1],"base64url").toString("utf8"));
  const id=uuid(claims.session_id);
  assert.equal(fixture(`select count(*) from auth.sessions where id='${id}' and user_id='${user}'`),"1");
  return {id,token:session.access_token};
}
const first=await signIn(),second=await signIn();
const sessionA=first.id,sessionB=second.id;
assert.notEqual(sessionA,sessionB,"two independent Auth sessions required");
const workspace="ca200000-0000-4000-8000-000000000001";
fixture(`
insert into public.workspaces(id,created_by,name) values ('${workspace}','${user}','Media concurrency');
insert into public.workspace_members(workspace_id,user_id,role,status) values ('${workspace}','${user}','owner','active');
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code) values ('${workspace}','affiliate','active','test-plan');
insert into public.workspace_hub_credit_accounts(workspace_id,hub_key,balance_credits) values ('${workspace}','affiliate',90);
update public.legal_document_versions set status='published',is_current=true,published_at=now() where document_type in ('terms_of_use','privacy_notice');
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select '${user}',d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current;
update luminar_media_internal.release_gates set enabled=true where action_key='affiliate.shopee.image.generate';
insert into public.workspace_hub_action_prices(hub_key,action_key,version,credits_per_use,is_active) values ('affiliate','affiliate.shopee.image.generate',2,30,true);
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active) values ('affiliate','affiliate.shopee.image.generate',1,20,86400,true);
`);
const run=promisify(execFile);
let sequence=0;
const trustedSql=(query,tag)=>`begin; set local role service_role; set local "request.jwt.claims"='{"role":"service_role"}'; set local application_name='${tag}'; ${query}; commit;`;
async function call(query,tag,ownerOnly=false){
  try{
    const {stdout}=await run("docker",[...args,"-c",ownerOnly?`begin; set local application_name='${tag}'; ${query}; commit;`:trustedSql(query,tag)],{encoding:"utf8",timeout:45000});
    return {ok:true,value:stdout.trim()};
  }catch(error){
    const code=String(error.stderr??"").match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1];
    if(!code) throw new Error("Local PostgreSQL request failed unexpectedly",{cause:error});
    if(tag==="luminar-custody-first"||tag==="luminar-custody-replay") return {ok:false,code,message:String(error.stderr??"").split("\n").find(line=>line.startsWith("ERROR:"))};
    return {ok:false,code};
  }
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function barrierRace(a,b,lockQuery=`select 1 from public.workspace_hub_entitlements where workspace_id='${workspace}' and hub_key='affiliate' for update`,ownerOnly=false){
  // A separate transaction holds the entitlement lock until BOTH competitors
  // are visible waiting for a lock in pg_stat_activity. Not a timing-only race.
  const holder=spawn("docker",args,{stdio:["pipe","pipe","pipe"]});
  let output="",err="";
  holder.stdout.on("data",chunk=>{output+=chunk;});
  holder.stderr.on("data",chunk=>{err+=chunk;});
  holder.stdin.on("error",()=>{});
  const ended=new Promise((resolve,reject)=>{
    holder.on("error",reject);
    holder.on("exit",code=>code===0?resolve():reject(new Error("Lock holder failed: "+err)));
  });
  // Attach immediately to avoid an unhandled rejection before cleanup.
  ended.catch(()=>{});
  holder.stdin.write(`begin; set local statement_timeout='30s'; ${lockQuery};\n\\echo barrier-ready\n`);
  const tags=[`luminar-media-ci-${++sequence}-a`,`luminar-media-ci-${sequence}-b`];
  let pending=[];
  try{
    for(let i=0;i<100 && !output.includes("barrier-ready");i++) await sleep(100);
    assert.ok(output.includes("barrier-ready"),"lock barrier did not start");
    pending=[call(a,tags[0],ownerOnly),call(b,tags[1],ownerOnly)];
    const both=Promise.all(pending);
    both.catch(()=>{});
    let blocked=false;
    for(let i=0;i<100;i++){
      const n=fixture(`select count(*) from pg_stat_activity where application_name in ('${tags[0]}','${tags[1]}') and wait_event_type='Lock'`);
      if(n==="2"){blocked=true;break;}
      await sleep(100);
    }
    assert.ok(blocked,"both independent transactions must reach lock contention");
    holder.stdin.end("commit;\n");
    await ended;
    return await both;
  }finally{
    if(!holder.stdin.destroyed && !holder.stdin.writableEnded) holder.stdin.end("rollback;\n");
    await ended.catch(()=>{});
    await Promise.allSettled(pending);
  }
}
const create=(key,session,benefit="Conexao sem fio")=>`select public.create_shopee_affiliate_media_job('${workspace}','${user}','${session}','${key}','Fone Bluetooth','${benefit}','TikTok','image',null)`;
const claim=key=>`select public.claim_shopee_media_job('${key}',1)`;
const read=query=>fixture(query);
const duplicate=await barrierRace(create("parallel-duplicate",sessionA),create("parallel-duplicate",sessionB));
assert.ok(duplicate.every(x=>x.ok));
assert.match(duplicate[0].value,/^[a-f0-9]{64}$/);
assert.equal(duplicate[0].value,duplicate[1].value);
const key=duplicate[0].value;
assert.equal(read("select count(*) from luminar_media_internal.jobs"),"1");
assert.equal(read(`select reserved_credits from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"30");
const conflict=await barrierRace(create("parallel-conflict",sessionA,"Benefit A"),create("parallel-conflict",sessionB,"Benefit B"));
assert.equal(conflict.filter(x=>x.ok).length,1);
assert.deepEqual(conflict.filter(x=>!x.ok).map(x=>x.code),["22023"]);
const competing=await barrierRace(create("parallel-distinct-a",sessionA),create("parallel-distinct-b",sessionB));
assert.equal(competing.filter(x=>x.ok).length,1);
assert.deepEqual(competing.filter(x=>!x.ok).map(x=>x.code),["P0001"]);
assert.equal(read("select count(*) from luminar_media_internal.jobs"),"3");
assert.equal(read(`select count(*) from public.workspace_hub_credit_reservations where workspace_id='${workspace}'`),"3");
assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='reserve'`),"3");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"90:90");
assert.equal(read(`select sum(request_count) from public.workspace_hub_action_rate_buckets where workspace_id='${workspace}'`),"3");
console.log("Media concurrency: 3 contended pairs passed; duplicate, conflict, and competing balance.");

const claims=await barrierRace(claim(key),claim(key));
assert.ok(claims.every(x=>x.ok));
const granted=claims.filter(x=>x.value);
assert.equal(granted.length,1);
const payload=JSON.parse(granted[0].value);
assert.equal(payload.jobKey,key);
assert.equal(payload.revision,2);
assert.match(payload.claimToken,/^[a-f0-9-]{36}$/);
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${key}'`),"dispatching");
const intent=`select public.begin_shopee_media_dispatch('${key}','${payload.claimToken}','synthetic')`;
const intentRace=await barrierRace(intent,intent,`select 1 from luminar_media_internal.jobs where job_key='${key}' for update`);
assert.ok(intentRace.every(x=>x.ok));
assert.deepEqual(intentRace.map(x=>x.value).sort(),["f","t"]);
assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"1");
console.log("Media dispatch: two simultaneous intent calls, exactly one permission to submit.");
const early=await call(`select public.expire_shopee_media_claim('${key}',2)`,"luminar-media-ci-early");
assert.deepEqual(early,{ok:true,value:"f"});
fixture(`update luminar_media_internal.jobs set claim_expires_at=clock_timestamp()-interval '1 second' where job_key='${key}'`);
const expired=await call(`select public.expire_shopee_media_claim('${key}',2)`,"luminar-media-ci-expiry");
assert.deepEqual(expired,{ok:true,value:"t"});
assert.deepEqual(await call(claim(key),"luminar-media-ci-no-retry"),{ok:true,value:""});
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${key}'`),"reconciliation_required");
const other=conflict.find(x=>x.ok).value;
fixture("update luminar_media_internal.release_gates set enabled=false;");
assert.deepEqual(await call(claim(other),"luminar-media-ci-gate"),{ok:true,value:""});
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${other}'`),"release_pending");
const list=await call("select count(*) from public.list_ready_shopee_media_jobs(10)","luminar-media-ci-list");
assert.deepEqual(list,{ok:true,value:"1"});
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"90:90");
console.log("Media queue: 2 concurrent claims, one granted; expiry holds credits, gate closure blocks dispatch.");

const review=`select public.reconcile_shopee_media_dispatch('${key}','${payload.claimToken}','synthetic','ci-result-1','ca900000-0000-4000-8000-000000000001','${"e".repeat(64)}','provider_support')`;
const reviewRace=await barrierRace(review,review,`select 1 from luminar_media_internal.jobs where job_key='${key}' for update`);
assert.ok(reviewRace.every(x=>x.ok));
assert.deepEqual(reviewRace.map(x=>x.value).sort(),["f","t"]);
assert.equal(read(`select count(*) from luminar_media_internal.dispatch_reconciliations where job_key='${key}' and request_id='ci-result-1'`),"1");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"90:90");
console.log("Media review: concurrent identical evidence converges to one durable binding; credits unchanged.");
// Real Storage/Auth/REST integration uses the already-bound synthetic job.
// Keep all credentials local to the child test; no production parameters.
fixture("notify pgrst, 'reload schema'");
execFileSync("npm",["test","--","tests/unit/media-private-storage.test.ts"],{
  env:{...process.env,LUMINAR_STORAGE_CI:"yes",LUMINAR_STORAGE_JOB:key,LUMINAR_STORAGE_CLAIM:payload.claimToken,LUMINAR_STORAGE_OWNER_TOKEN:first.token},
  stdio:"inherit",timeout:90000
});
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${key}'`),"capture_pending");
const image=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=","base64");
const digest=createHash("sha256").update(image).digest("hex");
const register=`select public.register_shopee_media_asset('${key}',3,'${payload.claimToken}','ca500000-0000-4000-8000-000000000001','out-1','${digest}',${image.length},'image/png')`;
const assets=await barrierRace(register,register,`select 1 from luminar_media_internal.jobs where job_key='${key}' for update`);
assert.ok(assets.every(x=>x.ok));
assert.equal(assets[0].value,assets[1].value);
assert.equal(read("select count(*) from luminar_media_internal.assets"),"1");
console.log("Media assets: simultaneous identical registration, one immutable row.");
const finalize=`select public.settle_shopee_media_job('${key}',4)`;
// Settlement serializes on the job row, rather than the entitlement.
const settlements=await barrierRace(finalize,finalize,`select 1 from luminar_media_internal.jobs where job_key='${key}' for update`);
assert.deepEqual(settlements,[{ok:true,value:"succeeded"},{ok:true,value:"succeeded"}]);
assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='capture'`),"1");
const release=`select public.settle_shopee_media_job('${other}',2)`;
const releases=await barrierRace(release,release,`select 1 from luminar_media_internal.jobs where job_key='${other}' for update`);
assert.deepEqual(releases,[{ok:true,value:"cancelled"},{ok:true,value:"cancelled"}]);
assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='release'`),"1");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"30:60");
console.log("Media settlement: two contended pairs, one capture and one release; wallet and ledger consistent.");
// Actual post-settlement user JWT + private Storage read, isolated data only.
const libraryOtherCredentials={email:"media-library-"+randomUUID()+"@example.com",password:randomUUID()+"Aa1!"};
const libraryOther=await authRequest("/auth/v1/admin/users",adminHeaders,{...libraryOtherCredentials,email_confirm:true});
const libraryOtherSession=await authRequest("/auth/v1/token?grant_type=password",{apikey:anonKey},libraryOtherCredentials);
assert.ok(libraryOtherSession.access_token&&libraryOtherSession.user.id===libraryOther.id&&libraryOther.id!==user);
execFileSync("npm",["test","--","tests/unit/media-library.test.ts"],{
  env:{...process.env,LUMINAR_LIBRARY_CI:"yes",LUMINAR_LIBRARY_OWNER_TOKEN:first.token,LUMINAR_LIBRARY_OTHER_TOKEN:libraryOtherSession.access_token},
  stdio:"inherit",timeout:90000
});
console.log("Media library: authenticated owner can download verified bytes after capture; different account denied, no signed URL.");
// Observe the existing reserved job in the authenticated browser before and
// after the actual lost-response recovery test; do not add a fake UI action.
const remaining=competing.find(x=>x.ok).value;
await exerciseMediaLibraryBrowser({api,apikey:anonKey,secret:value("SECRET_KEY"),workspace,
  asset:"ca500000-0000-4000-8000-000000000001",image,fixture,
  owner:{id:user,credentials,preservedSessions:[sessionA,sessionB]},
  other:{id:uuid(libraryOther.id),credentials:libraryOtherCredentials},
  beginRecovery:async()=>{
    assert.deepEqual(await call(claim(remaining),"luminar-media-ci-recovery-gate"),{ok:true,value:""});
    assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${remaining}'`),"release_pending");
  },
  finishRecovery:async()=>{
    execFileSync("npm",["test","--","tests/unit/media-recovery-rpc.test.ts"],{
      env:{...process.env,LUMINAR_MEDIA_RECOVERY_CI:"yes",LUMINAR_MEDIA_RECOVERY_JOB:remaining,LUMINAR_MEDIA_RECOVERY_TERMINAL:key},
      stdio:"inherit",timeout:90000
    });
    assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${remaining}'`),"cancelled");
    assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='release'`),"2");
    assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='capture'`),"1");
    assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"0:60");
    assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"1");
    assert.equal(read("select count(*) from luminar_media_internal.jobs"),"3");
    console.log("Media recovery: lost committed responses; exact replay, no extra dispatch, reserve or settlement.");
  }
});

// Full synthetic video pipeline: fixture-only prices and release gates are
// enabled exclusively in this already disposable stack. No hosted calls.
fixture(`
update luminar_media_internal.release_gates set enabled=true where action_key in
 ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate');
update public.workspace_hub_action_prices set is_active=false where hub_key='affiliate' and action_key in
 ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate');
update public.workspace_hub_action_rate_policies set is_active=false where hub_key='affiliate' and action_key in
 ('affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate');
insert into public.workspace_hub_action_prices(hub_key,action_key,version,credits_per_use,is_active)
 values ('affiliate','affiliate.shopee.video.grok_lite.generate',999,10,true),('affiliate','affiliate.shopee.video.minimax.generate',999,10,true);
insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
 values ('affiliate','affiliate.shopee.video.grok_lite.generate',999,20,86400,true),('affiliate','affiliate.shopee.video.minimax.generate',999,20,86400,true);
`);
const sha256=raw=>createHash("sha256").update(raw).digest("hex");
const pilotDate=offset=>new Date(Date.now()+offset).toISOString().replace(/\.\d{3}Z$/,"Z");
function budgetPlan(jobs){
  return {version:1,mode:"budget_review_only",currency:"USD",reviewId:randomUUID(),
    projectRef:"disposablefixtureabc",expiresAt:pilotDate(600000),budgetMicros:jobs.length*1000+2000,
    priorExposureMicros:1000,otherCostsMicros:1000,maxAttemptsPerAccount:jobs.length,
    maxMicrosPerAccount:jobs.length*1000,
    quotes:[...new Set(jobs.map(j=>j.provider))].map(provider=>({provider,
      profile:provider==="fal-flux-schnell"?"image-576x1024-jpeg-4steps":"video-8s-9x16-480p-silent",
      maximumMicrosPerAttempt:1000,maxAttempts:jobs.filter(j=>j.provider===provider).length,
      reviewedAt:pilotDate(-60000),validUntil:pilotDate(1200000),evidenceSha256:sha256(randomUUID())})),jobs};
}
function budgetSql(raw,approval=sha256(randomUUID()),digest=sha256(raw)){
  return "select luminar_media_internal.provision_pilot_budget('"+raw.replaceAll("'","''")+"','"+digest+"','"+approval+"')";
}
function costReviewSql({jobKey,provider,requestId,reviewId,chargeSha,evidenceSha,currency="USD",amount=1000}){
  const values=[jobKey,provider,requestId,reviewId,chargeSha,evidenceSha,currency].map(x=>"'"+x.replaceAll("'","''")+"'");
  assert.ok(/^(?:[0-9]+(?:\.[0-9]+)?|-[0-9]+)$/.test(String(amount)),"synthetic numeric amount");
  return "select luminar_media_internal.record_pilot_cost_review("+values.join(",")+","+amount+")";
}
function costReview(jobKey,provider,requestId,amount){
  return {jobKey,provider,requestId,reviewId:randomUUID(),chargeSha:sha256(randomUUID()),evidenceSha:sha256(randomUUID()),amount};
}
const videoClaims=[],videoBudgetJobs=[];
for(const [index,variant] of ["grok_lite","minimax","grok_lite"].entries()){
  const job=await call(`select public.create_shopee_affiliate_media_job('${workspace}','${user}','${sessionA}','video-fixture-${index}','Produto ficticio','Beneficio sintetico','TikTok','video','${variant}')`,"luminar-media-ci-video-create");
  assert.ok(job.ok);
  assert.match(job.value,/^[a-f0-9]{64}$/);
  const acquired=await call(claim(job.value),"luminar-media-ci-video-claim");
  assert.ok(acquired.ok && acquired.value);
  const data=JSON.parse(acquired.value);
  assert.equal(data.jobKey,job.value);
  assert.equal(data.revision,2);
  // Provision only an exact synthetic request, in the disposable DB.
  const prompt=["Crie um vídeo publicitário vertical de produto. Não invente características, preços ou avaliações.",
    "Produto: "+data.productName,"Benefício informado: "+data.benefit,"Canal editorial: "+data.channel].join("\n");
  const common={prompt,duration:8,aspect_ratio:"9:16",generate_audio:false};
  const provider=variant==="grok_lite"?"grok-imagine-video-1.5-lite":"fal-minimax-h3-max";
  const body=variant==="grok_lite"?{...common,model:provider,resolution:"480p"}:
    {...common,resolution:"480P",enable_safety_checker:true,prompt_expansion_mode:"disabled",sync_mode:false};
  const digest=createHash("sha256").update(JSON.stringify(body)).digest("hex");
  videoBudgetJobs.push({accountId:user,jobKey:data.jobKey,provider,requestSha256:digest});
  videoClaims.push(data);
}
const videoBudget=budgetPlan(videoBudgetJobs);
const videoCanonical=canonicalStudioPilotBudget(videoBudget);
const firstBudgetJob=videoBudgetJobs[0];
assert.equal((await call(`insert into luminar_media_internal.video_submission_grants(job_key,provider,request_sha256,expires_at) values ('${firstBudgetJob.jobKey}','${firstBudgetJob.provider}','${firstBudgetJob.requestSha256}',clock_timestamp()+interval '10 minutes')`,"luminar-budget-unallocated",true)).code,"23503");
assert.equal((await call(budgetSql(videoCanonical),"luminar-budget-service-denied")).code,"42501");
assert.equal((await call(budgetSql(videoCanonical,sha256(randomUUID()),"0".repeat(64)),"luminar-budget-digest",true)).code,"22023");
for(const [name,change] of [
  ["over-budget",{budgetMicros:videoBudget.budgetMicros-1}],
  ["account-cost",{maxMicrosPerAccount:1}],
  ["account-attempt",{maxAttemptsPerAccount:1}],
  ["wrong-owner",{jobs:videoBudgetJobs.map((j,i)=>i===0?{...j,accountId:randomUUID()}:j)}],
  ["provider-cap",{quotes:videoBudget.quotes.map(q=>({...q,maxAttempts:1}))}],
  ["expired",{expiresAt:pilotDate(-1000)}],
]){
  assert.equal((await call(budgetSql(JSON.stringify({...videoBudget,...change})),"luminar-budget-"+name,true)).code,"22023",name);
}
assert.equal(read("select revision from luminar_media_internal.pilot_budget_issuance"),"0");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets"),"0");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budget_allocations"),"0");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_grants"),"0");
const publishVideoBudget=budgetSql(videoCanonical);
const duplicateBudget=await Promise.all([call(publishVideoBudget,"luminar-budget-first",true),call(publishVideoBudget,"luminar-budget-replay",true)]);
assert.equal(duplicateBudget.filter(r=>r.ok && r.value==="t").length,1);
assert.equal(duplicateBudget.filter(r=>r.code==="23505").length,1);
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets"),"1");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budget_allocations"),"3");
assert.equal(read("select sum(maximum_micros) from luminar_media_internal.pilot_budget_allocations"),"3000");
assert.equal(read("select revision from luminar_media_internal.pilot_budget_issuance"),"1");
assert.equal((await call(budgetSql(canonicalStudioPilotBudget(budgetPlan(videoBudgetJobs))),"luminar-budget-job-reuse",true)).code,"23505");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets"),"1");
console.log("Pilot budget: authenticated grants denied, exact digest, atomic caps and account match, unique batch and job allocation.");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='not_consumed'"),"3");
assert.equal((await call(`select luminar_media_internal.pilot_fal_dispatch_binding('${videoBudgetJobs[1].jobKey}','${user}')`,"luminar-fal-unconsumed-read",true)).code,"22023");
// Synthetic pre-dispatch identity, independently constructed in canonical TS order.
// Observations are written before the paid-grant simulation (never a provider call).
const identityScope=sha256(JSON.stringify(["luminar-fal-account-scope-v1",videoBudget.projectRef,"synthetic-fal-account"]));
const identityQuote=x=>"'"+x.replaceAll("'","''")+"'";
function makeIdentity(job,overrides={}){
  const context={jobKey:job.jobKey,userId:job.accountId,projectRef:videoBudget.projectRef,provider:job.provider,
    requestSha256:job.requestSha256,billingScopeSha256:identityScope,...overrides};
  const observedAt=read(`select to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
  const evidence={version:1,context,observedAt,generationKeyIdSha256:sha256("fixture-gen"),billingKeyIdSha256:sha256("fixture-bill"),
    accountBodySha256:sha256("account-response"),inventoryPageSha256:[sha256("page1"),sha256("page2")]};
  return {evidence,manifest:JSON.stringify(evidence),identitySha256:sha256(JSON.stringify(evidence))};
}
function recordIdentity(job,e,scope=identityScope){return "select luminar_media_internal.record_pilot_fal_dispatch_identity("+
  [job.jobKey,job.accountId,videoBudget.projectRef,scope,e.manifest,e.identitySha256].map(identityQuote).join(",")+")";}
const videoIdentity=makeIdentity(videoBudgetJobs[1]);
const earlyKey=sha256("fixture-gen"),earlyEvidence=sha256("early-retirement");
const earlyReceipt=sha256(JSON.stringify(["fal-credential-retirement-v1",earlyKey,"rotated",earlyEvidence]));
const earlyRetire="select luminar_media_internal.retire_pilot_fal_credential("+[earlyKey,"rotated",earlyEvidence,earlyReceipt].map(identityQuote).join(",")+")";
assert.equal((await call(earlyRetire+";"+recordIdentity(videoBudgetJobs[1],videoIdentity),"luminar-retired-key-before-identity",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_credential_retirements"),"0");
for(const offset of [-61000,61000]){
  const invalid=makeIdentity(videoBudgetJobs[1]);invalid.evidence.observedAt=new Date(Date.parse(invalid.evidence.observedAt)+offset).toISOString();
  invalid.manifest=JSON.stringify(invalid.evidence);invalid.identitySha256=sha256(invalid.manifest);
  assert.equal((await call(recordIdentity(videoBudgetJobs[1],invalid),"luminar-identity-invalid-time",true)).code,"22023");
}

assert.equal((await call(recordIdentity(videoBudgetJobs[1],videoIdentity),"luminar-identity-service-denied")).code,"42501");
assert.equal((await call(recordIdentity(videoBudgetJobs[0],makeIdentity(videoBudgetJobs[0])),"luminar-identity-grok-denied",true)).code,"22023");
for(const [name,e] of [["wrong-digest",{...videoIdentity,identitySha256:"0".repeat(64)}],
  ["wrong-user",makeIdentity(videoBudgetJobs[1],{userId:randomUUID()})],
  ["wrong-body",makeIdentity(videoBudgetJobs[1],{requestSha256:sha256("wrong")})],
  ["duplicate",{manifest:videoIdentity.manifest.replace('"version":1','"version":1,"version":1'),identitySha256:sha256(videoIdentity.manifest.replace('"version":1','"version":1,"version":1'))}]]){
  assert.equal((await call(recordIdentity(videoBudgetJobs[1],e),"luminar-identity-"+name,true)).code,"22023",name);
}
const identityReplays=await Promise.all([call(recordIdentity(videoBudgetJobs[1],videoIdentity),"luminar-identity-first",true),call(recordIdentity(videoBudgetJobs[1],videoIdentity),"luminar-identity-replay",true)]);
assert.equal(identityReplays.filter(r=>r.ok&&r.value===videoIdentity.identitySha256).length,2,JSON.stringify(identityReplays));
const changedIdentity=makeIdentity(videoBudgetJobs[1]);changedIdentity.evidence.accountBodySha256=sha256("changed");changedIdentity.manifest=JSON.stringify(changedIdentity.evidence);changedIdentity.identitySha256=sha256(changedIdentity.manifest);
assert.equal((await call(recordIdentity(videoBudgetJobs[1],changedIdentity),"luminar-identity-conflict",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_dispatch_identities"),"1");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_grants where consumed_at is not null"),"0");
// Independent account approval is recorded BEFORE consumption. All identifiers
// and external evidence hashes here are synthetic, never a provider claim.
const providerAccountHash=sha256(JSON.stringify(["fal-webhook-account-v1","synthetic-fal-account-id"]));
function makeAccountApproval(job,e,overrides={}){
  const d={jobKey:job.jobKey,userId:job.accountId,projectRef:videoBudget.projectRef,billingScopeSha256:identityScope,
    identitySha256:e.identitySha256,providerAccountSha256:providerAccountHash,sourceEvidenceSha256:sha256("external-fixture-evidence"),
    validFrom:new Date(Date.parse(e.evidence.observedAt)-1000).toISOString(),validUntil:new Date(Date.parse(e.evidence.observedAt)+3600000).toISOString(),...overrides};
  const params=[d.jobKey,d.userId,d.projectRef,d.billingScopeSha256,d.identitySha256,d.providerAccountSha256,d.sourceEvidenceSha256,d.validFrom,d.validUntil];
  return {d,params,approvalSha256:sha256(JSON.stringify(["fal-account-approval-v1",...params]))};
}
const accountApprovalSql=a=>"select luminar_media_internal.record_pilot_fal_account_approval("+[...a.params,a.approvalSha256].map(identityQuote).join(",")+")";
const videoApproval=makeAccountApproval(videoBudgetJobs[1],videoIdentity);
assert.equal((await call(accountApprovalSql(videoApproval),"luminar-account-approval-service-denied")).code,"42501");
for(const [name,change] of [["owner",{userId:randomUUID()}],["scope",{billingScopeSha256:sha256("other-scope")}],["identity",{identitySha256:sha256("other-identity")}],
 ["self-evidence",{sourceEvidenceSha256:videoIdentity.identitySha256}],["inventory-evidence",{sourceEvidenceSha256:videoIdentity.evidence.inventoryPageSha256[0]}],
 ["future-source",{validFrom:new Date(Date.parse(videoIdentity.evidence.observedAt)+1000).toISOString()}],
 ["expired",{validUntil:videoIdentity.evidence.observedAt}],["long",{validUntil:new Date(Date.parse(videoIdentity.evidence.observedAt)+86400000).toISOString()}]]){
  assert.equal((await call(accountApprovalSql(makeAccountApproval(videoBudgetJobs[1],videoIdentity,change)),"luminar-account-approval-"+name,true)).code,"22023",name);
}
assert.equal((await call(accountApprovalSql({...videoApproval,approvalSha256:sha256("tampered")}),"luminar-account-approval-digest",true)).code,"22023");
const accountApprovalReplays=await Promise.all([call(accountApprovalSql(videoApproval),"luminar-account-approval-first",true),call(accountApprovalSql(videoApproval),"luminar-account-approval-replay",true)]);
assert.equal(accountApprovalReplays.filter(r=>r.ok&&r.value===videoApproval.approvalSha256).length,2,JSON.stringify(accountApprovalReplays));
assert.equal((await call(accountApprovalSql(makeAccountApproval(videoBudgetJobs[1],videoIdentity,{providerAccountSha256:sha256("wrong-account")})),"luminar-account-approval-conflict",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_account_approvals"),"1");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_grants where consumed_at is not null"),"0");
// Revocation is an independent append-only administrative action. Prove
// pre-consumption replay rejection inside a transaction that rolls back.
function makeRevocation(a,overrides={}){
  const d={jobKey:a.d.jobKey,userId:a.d.userId,projectRef:a.d.projectRef,billingScopeSha256:a.d.billingScopeSha256,
    approvalSha256:a.approvalSha256,reason:"credential_rotated",evidenceSha256:sha256("synthetic-revocation-evidence"),...overrides};
  const params=[d.jobKey,d.userId,d.projectRef,d.billingScopeSha256,d.approvalSha256,d.reason,d.evidenceSha256];
  return {d,params,revocationSha256:sha256(JSON.stringify(["fal-account-revocation-v1",...params]))};
}
const revokeApprovalSql=r=>"select luminar_media_internal.revoke_pilot_fal_account_approval("+[...r.params,r.revocationSha256].map(identityQuote).join(",")+")";
const preRevocation=makeRevocation(videoApproval);
assert.equal((await call(revokeApprovalSql(preRevocation),"luminar-account-revoke-service-denied")).code,"42501");
assert.equal(fixture("begin;"+revokeApprovalSql(preRevocation)+";rollback;"),preRevocation.revocationSha256);
assert.equal((await call(revokeApprovalSql(preRevocation)+";"+accountApprovalSql(videoApproval),"luminar-account-revoke-prior-consumption",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_account_revocations"),"0");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_grants where consumed_at is not null"),"0");
const prematureCost=costReview(firstBudgetJob.jobKey,firstBudgetJob.provider,"unbound-fixture",0);
assert.equal((await call(costReviewSql(prematureCost),"luminar-cost-unsubmitted",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_reviews"),"0");

assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"30:60");
execFileSync("npm",["test","--","tests/unit/media-video-pipeline-ci.test.ts"],{
  env:{...process.env,LUMINAR_VIDEO_PIPELINE_CI:"yes",LUMINAR_VIDEO_WIRE_SIMULATION:"yes",LUMINAR_VIDEO_PIPELINE_USER:user,LUMINAR_VIDEO_PIPELINE_WORKSPACE:workspace,LUMINAR_VIDEO_PIPELINE_OWNER_TOKEN:first.token,LUMINAR_VIDEO_PIPELINE_OTHER_TOKEN:libraryOtherSession.access_token,LUMINAR_VIDEO_PIPELINE_CLAIMS:JSON.stringify(videoClaims)},
  stdio:"inherit",timeout:150000
});
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${videoClaims[0].jobKey}'`),"succeeded");
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${videoClaims[1].jobKey}'`),"succeeded");
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${videoClaims[2].jobKey}'`),"dispatching");
assert.equal(read("select count(*) from luminar_media_internal.assets where mime='video/mp4'"),"2");
assert.equal(read(`select count(*) from luminar_media_internal.fal_video_callback_receipts where job_key='${videoClaims[1].jobKey}'`),"1");
assert.equal(read("select count(*) from luminar_media_internal.fal_video_callback_receipts"),"1");
console.log("Fal callback: signed duplicate converged on one private receipt, unknown ID never bound.");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_grants where consumed_at is not null"),"3");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_receipts r join luminar_media_internal.dispatches d using(job_key) where r.provider=d.provider and r.request_id=d.request_id"),"3");
assert.equal(read("select has_table_privilege('authenticated','luminar_media_internal.video_submission_grants','INSERT')"),"f");
assert.equal(read("select has_function_privilege('authenticated','public.consume_shopee_video_submission_grant(uuid,text,uuid,text,text)','EXECUTE')"),"f");
console.log("Video submission: three one-shot grants and matching private receipts, no user privileges.");
assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"4");
assert.equal(read("select count(*) from luminar_media_internal.jobs"),"6");
assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='capture'`),"3");
assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${workspace}' and entry_type='release'`),"2");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"10:40");
console.log("Media video pipeline: two synthetic provider outputs stored/captured once; short output held; wallet consistent.");
// Actual JWT + named REST RPC, no provider call or ledger mutation.
const creationHistory=await authRequest("/rest/v1/rpc/list_shopee_media_creation_history",
  {apikey:anonKey,Authorization:"Bearer "+first.token},{p_workspace:workspace,p_limit:20});
assert.equal(creationHistory.length,6);
assert.equal(creationHistory.filter(row=>row.status==="succeeded").length,3);
assert.equal(creationHistory.filter(row=>row.status==="dispatching").length,1);
assert.equal(creationHistory.filter(row=>row.creditState==="captured"&&row.status==="succeeded").length,3);
assert.equal(creationHistory.filter(row=>row.creditState==="released"&&["failed","cancelled"].includes(row.status)).length,2);
assert.equal(creationHistory.filter(row=>row.creditState==="reserved"&&row.status==="dispatching").length,1);
assert.equal(creationHistory.find(row=>row.jobKey===key).assetId,"ca500000-0000-4000-8000-000000000001");
assert.equal(creationHistory.filter(row=>row.assetId!==null).length,3);
assert.ok(creationHistory.filter(row=>row.status!=="succeeded").every(row=>row.assetId===null));
for (const row of creationHistory.filter(row=>row.assetId!==null)) {
  const descriptor=await authRequest("/rest/v1/rpc/get_shopee_media_library_asset",
    {apikey:anonKey,Authorization:"Bearer "+first.token},{p_workspace:workspace,p_asset:row.assetId});
  assert.equal(descriptor.jobKey,row.jobKey);
  assert.equal(descriptor.assetId,row.assetId);
}

assert.ok(creationHistory.every(row=>Object.keys(row).sort().join(",")==="assetId,createdAt,creditState,format,jobKey,productName,status"));
const foreignHistory=await fetch(api+"/rest/v1/rpc/list_shopee_media_creation_history",{method:"POST",
  headers:{apikey:anonKey,Authorization:"Bearer "+libraryOtherSession.access_token,"Content-Type":"application/json"},
  body:JSON.stringify({p_workspace:workspace,p_limit:20}),redirect:"error",signal:AbortSignal.timeout(10000)});
if(foreignHistory.ok) assert.deepEqual(await foreignHistory.json(),[]);
else { assert.equal(foreignHistory.status,403); await foreignHistory.body?.cancel(); }
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"10:40");
console.log("Media creation history: own durable statuses, foreign account denied or empty, wallet unchanged.");
// Mixed history: two newer videos and the previous PNG. A one-row image
// page must find the older PNG, not filter a page of newer videos in memory.
const ownLibraryPage=(kind,before=null)=>authRequest("/rest/v1/rpc/list_shopee_media_library",
  {apikey:anonKey,Authorization:"Bearer "+first.token},
  {p_workspace:workspace,p_before:before?.registeredAt??null,p_before_id:before?.assetId??null,p_limit:1,p_kind:kind});
const latest=await ownLibraryPage("todos");
assert.equal(latest.length,1);
assert.equal(latest[0].mime,"video/mp4");
const imagePage=await ownLibraryPage("imagens");
assert.equal(imagePage.length,1);
assert.equal(imagePage[0].assetId,"ca500000-0000-4000-8000-000000000001");
assert.equal(imagePage[0].mime,"image/png");
assert.deepEqual(await ownLibraryPage("imagens",imagePage[0]),[]);
const firstVideo=await ownLibraryPage("videos");
const secondVideo=await ownLibraryPage("videos",firstVideo[0]);
assert.equal(firstVideo[0].mime,"video/mp4");
assert.equal(secondVideo[0].mime,"video/mp4");
assert.notEqual(firstVideo[0].assetId,secondVideo[0].assetId);
assert.deepEqual(await ownLibraryPage("videos",secondVideo[0]),[]);
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"10:40");
console.log("Media library: filtering occurs before page limit; older image and two video pages found with no wallet changes.");

// The workflow always discards the entire stack; no live tables, APIs or providers.

// Independent worker connections contend for the global recovery cursor.
// Only local fixtures alter the clock/gate; no forced takeover endpoint.
fixture("update luminar_media_internal.recovery_admission set enabled=true");
const acquire="select public.acquire_shopee_media_recovery_admission()";
const slotRace=await barrierRace(acquire,acquire,"select 1 from luminar_media_internal.recovery_admission where singleton for update");
assert.ok(slotRace.every(x=>x.ok));
assert.equal(slotRace.filter(x=>x.value).length,1);
const slot=JSON.parse(slotRace.find(x=>x.value).value);
assert.equal(slot.after,null);
uuid(slot.token);
fixture("update luminar_media_internal.recovery_admission set acquired_at=clock_timestamp()-interval '2 days'");
assert.deepEqual(await call(acquire,"luminar-recovery-no-takeover"),{ok:true,value:""});
const complete=(token,outcome,after)=>`select public.complete_shopee_media_recovery_admission('${uuid(token)}','${outcome}',${after===null?"null":"'"+after+"'"})`;
const cursor="a".repeat(64);
assert.deepEqual(await call(complete(slot.token,"page",cursor),"luminar-recovery-complete"),{ok:true,value:"t"});
assert.deepEqual(await call(acquire,"luminar-recovery-cooldown"),{ok:true,value:""});
fixture("update luminar_media_internal.recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second'");
const secondSlot=JSON.parse((await call(acquire,"luminar-recovery-next")).value);
assert.equal(secondSlot.after,cursor);
assert.notEqual(secondSlot.token,slot.token);
assert.deepEqual(await call(complete(slot.token,"sweep",null),"luminar-recovery-stale"),{ok:true,value:"f"});
assert.deepEqual(await call(complete(secondSlot.token,"sweep",null),"luminar-recovery-sweep"),{ok:true,value:"t"});
assert.equal(read("select count(*) from luminar_media_internal.recovery_admission where token is null and after_key is null and failures=0"),"1");
assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"4");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"10:40");
console.log("Distributed recovery admission: two contended connections, one grant; durable cursor and cooldown; stale token rejected; wallet unchanged.");

// Check real PostgREST signatures and privileges, not just direct SQL.
fixture("update luminar_media_internal.recovery_admission set next_eligible_at=clock_timestamp()-interval '1 second'; notify pgrst, 'reload schema';");
async function admissionRpc(name,body,headers=adminHeaders){
  return fetch(api+"/rest/v1/rpc/"+name,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(10000)});
}
const denied=await admissionRpc("acquire_shopee_media_recovery_admission",{},{apikey:anonKey,Authorization:"Bearer "+first.token});
assert.ok(!denied.ok,"authenticated workspace owner must not access worker admission");
await denied.body?.cancel();
const grantedRpc=await admissionRpc("acquire_shopee_media_recovery_admission",{});
assert.ok(grantedRpc.ok,"local service acquire RPC HTTP "+grantedRpc.status);
const restSlot=await grantedRpc.json();
assert.equal(restSlot.after,null);
const completeRpc=await admissionRpc("complete_shopee_media_recovery_admission",{p_token:uuid(restSlot.token),p_outcome:"sweep",p_after:null});
assert.ok(completeRpc.ok,"local service complete RPC HTTP "+completeRpc.status);
assert.equal(await completeRpc.json(),true);
console.log("Distributed recovery admission: real local REST grant and completion; authenticated owner denied.");

// Synthetic incident: no actual worker is running. Pause before attesting.
fixture("update luminar_media_internal.recovery_admission set enabled=true,after_key=repeat('b',64),failures=2,next_eligible_at=clock_timestamp()-interval '1 second'");
const orphan=JSON.parse((await call(acquire,"luminar-recovery-orphan")).value);
const orphanHash=createHash("sha256").update(uuid(orphan.token)).digest("hex");
fixture("update luminar_media_internal.recovery_admission set enabled=false");
const stoppedAt=fixture("select clock_timestamp()::text");
assert.match(stoppedAt,/^[0-9:. +-]+$/);
const incident=randomUUID();
const recoverIncident=`select luminar_media_internal.recover_orphaned_admission('${incident}','${orphanHash}','${"e".repeat(64)}','worker_terminated','${stoppedAt}'::timestamptz)`;
assert.deepEqual(await call(recoverIncident,"luminar-recovery-worker-denied"),{ok:false,code:"42501"});
const incidentRace=await barrierRace(recoverIncident,recoverIncident,"select 1 from luminar_media_internal.recovery_admission where singleton for update",true);
assert.ok(incidentRace.every(x=>x.ok));
assert.deepEqual(incidentRace.map(x=>x.value).sort(),["already_recovered","recovered"]);
assert.equal(read("select count(*) from luminar_media_internal.recovery_admission_incidents"),"1");
assert.equal(read("select count(*) from luminar_media_internal.recovery_admission where not enabled and token is null and after_key=repeat('b',64) and failures=2 and next_eligible_at>clock_timestamp()"),"1");
assert.deepEqual(await call(acquire,"luminar-recovery-still-paused"),{ok:true,value:""});
assert.deepEqual(await call(complete(orphan.token,"sweep",null),"luminar-recovery-old-completion"),{ok:true,value:"f"});
assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"4");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"10:40");
console.log("Recovery incident: concurrent owner calls recorded one immutable incident, old token rejected, cursor and credits unchanged, gate closed.");

// Independent account admission: a held admission row for A must not block B.
const capacityCredentials={email:"capacity-"+randomUUID()+"@example.com",password:randomUUID()+"Aa1!"};
const capacityOwner=await authRequest("/auth/v1/admin/users",adminHeaders,{...capacityCredentials,email_confirm:true});
const capacityUser=uuid(capacityOwner.id);
const capacityAuth=await authRequest("/auth/v1/token?grant_type=password",{apikey:anonKey},capacityCredentials);
assert.ok(capacityAuth.access_token && capacityAuth.user.id===capacityUser && capacityAuth.user.email_confirmed_at);
const capacitySession=uuid(JSON.parse(Buffer.from(capacityAuth.access_token.split(".")[1],"base64url").toString("utf8")).session_id);
const capacityWorkspace=randomUUID();
fixture(`
insert into public.workspaces(id,created_by,name) values ('${capacityWorkspace}','${capacityUser}','Capacity concurrency');
insert into public.workspace_members(workspace_id,user_id,role,status) values ('${capacityWorkspace}','${capacityUser}','owner','active');
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code) values ('${capacityWorkspace}','affiliate','active','test-plan');
insert into public.workspace_hub_credit_accounts(workspace_id,hub_key,balance_credits) values ('${capacityWorkspace}','affiliate',40);
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
select '${capacityUser}',d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
from public.legal_document_versions d where d.status='published' and d.is_current;
update luminar_media_internal.generation_capacity set user_limit=2;
`);
const capacityCreate=(w,u,s,r)=>`select public.create_shopee_affiliate_media_job('${w}','${u}','${s}','${r}','Produto ficticio','Beneficio sintetico','TikTok','video','grok_lite')`;
const ca=await call(capacityCreate(workspace,user,sessionA,"capacity-fixture-a"),"luminar-capacity-create-a");
const cb=await call(capacityCreate(capacityWorkspace,capacityUser,capacitySession,"capacity-fixture-b"),"luminar-capacity-create-b");
assert.ok(ca.ok && cb.ok);
assert.match(ca.value,/^[a-f0-9]{64}$/);
assert.match(cb.value,/^[a-f0-9]{64}$/);
assert.equal(read("select count(*) from luminar_media_internal.jobs where claim_token is not null and status in ('dispatching','reconciliation_required','capture_pending','release_pending')"),"1");
// Keep A's own admission lock held while B completes its claim. Do not
// release A merely to make B progress: this is a real independence test.
const isolatedHolder=spawn("docker",args,{stdio:["pipe","pipe","pipe"]});
let isolatedOutput="",isolatedError="";
isolatedHolder.stdout.on("data",c=>{isolatedOutput+=c;});
isolatedHolder.stderr.on("data",c=>{isolatedError+=c;});
isolatedHolder.stdin.on("error",()=>{});
const isolatedEnded=new Promise((resolve,reject)=>{
  isolatedHolder.on("error",reject);
  isolatedHolder.on("exit",code=>code===0?resolve():reject(new Error("Isolation holder failed: "+isolatedError)));
});
isolatedEnded.catch(()=>{});
let blockedClaim;
try{
  isolatedHolder.stdin.write(`begin; select 1 from luminar_media_internal.generation_user_admission where user_id='${user}' for update;\n\\echo isolated-ready\n`);
  for(let i=0;i<100&&!isolatedOutput.includes("isolated-ready");i++)await sleep(100);
  assert.ok(isolatedOutput.includes("isolated-ready"));
  blockedClaim=call(claim(ca.value),"luminar-capacity-account-a");
  blockedClaim.catch(()=>{});
  let waiting=false;
  for(let i=0;i<100;i++){
    if(fixture("select count(*) from pg_stat_activity where application_name='luminar-capacity-account-a' and wait_event_type='Lock'")==="1"){waiting=true;break;}
    await sleep(100);
  }
  assert.ok(waiting,"A must wait only on its own admission row");
  const independent=await call(claim(cb.value),"luminar-capacity-account-b");
  assert.ok(independent.ok&&independent.value,"B must claim before A's lock is released");
  assert.equal(JSON.parse(independent.value).jobKey,cb.value);
  assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${ca.value}'`),"reserved");
  isolatedHolder.stdin.end("commit;\n");
  await isolatedEnded;
  const resumed=await blockedClaim;
  assert.ok(resumed.ok&&resumed.value);
  assert.equal(JSON.parse(resumed.value).jobKey,ca.value);
}finally{
  if(!isolatedHolder.stdin.destroyed&&!isolatedHolder.stdin.writableEnded)isolatedHolder.stdin.end("rollback;\n");
  await isolatedEnded.catch(()=>{});
  if(blockedClaim)await blockedClaim.catch(()=>{});
}
assert.equal(read("select count(*) from luminar_media_internal.jobs where claim_token is not null and status in ('dispatching','reconciliation_required','capture_pending','release_pending')"),"3");
assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"4");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"20:40");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${capacityWorkspace}' and hub_key='affiliate'`),"10:40");
console.log("Account isolation: B admitted while A's admission row was held; both active, balances unchanged.");

// 500 unique synthetic account identities in the verified disposable stack.
// This proves simultaneous outstanding DB admission, not 500 provider starts,
// latency SLA, or 500 real network connections. No paid submission occurs.
fixture(`
begin;
create temp table burst_accounts on commit drop as
  select gen_random_uuid() as actor,gen_random_uuid() as session_id,gen_random_uuid() as workspace_id
  from generate_series(1,500);
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
  select actor,'authenticated','authenticated','burst-'||actor||'@example.invalid','',now(),'{}','{}',now(),now(),false,false from burst_accounts;
insert into auth.sessions(id,user_id,created_at,updated_at)
  select session_id,actor,now(),now() from burst_accounts;
insert into public.workspaces(id,created_by,name)
  select workspace_id,actor,'Synthetic burst' from burst_accounts;
insert into public.workspace_members(workspace_id,user_id,role,status)
  select workspace_id,actor,'owner','active' from burst_accounts;
insert into public.workspace_hub_entitlements(workspace_id,hub_key,status,plan_code)
  select workspace_id,'affiliate','active','test-plan' from burst_accounts;
insert into public.workspace_hub_credit_accounts(workspace_id,hub_key,balance_credits)
  select workspace_id,'affiliate',10 from burst_accounts;
insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
  select b.actor,d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
  from burst_accounts b cross join public.legal_document_versions d where d.status='published' and d.is_current;
set local "request.jwt.claims"='{"role":"service_role"}';
select count(public.create_shopee_affiliate_media_job(workspace_id,actor,session_id,'burst-fixture','Produto ficticio','Beneficio sintetico','TikTok','video','grok_lite')) from burst_accounts;
commit;
`);
const burstRows=read("select user_id||'|'||job_key from luminar_media_internal.jobs where request_key='burst-fixture' order by job_key").split("\n").map(line=>{
  const [actor,k]=line.split("|"); uuid(actor); assert.match(k,/^[a-f0-9]{64}$/);return {actor,k};
});
assert.equal(burstRows.length,500);
const groups=Array.from({length:10},(_,i)=>burstRows.slice(i*50,(i+1)*50));
// Recoverable event source: all 500 new rows already exist with the wallet
// reservation; no external enqueue or wake-up is needed to discover them.
const discovered=[];
let after=null;
for(let page=0;page<6;page++){
  const scan=await call(`select "userId" from public.list_due_shopee_video_accounts(${after?"'"+after+"'::uuid":"null"},100)`,"luminar-due-discover-"+page);
  assert.ok(scan.ok);
  if(!scan.value)break;
  const ids=scan.value.split("\n").map(uuid);
  discovered.push(...ids);after=ids.at(-1);
}
assert.deepEqual(discovered,burstRows.map(r=>r.actor).sort());
const dueGroups=await Promise.all(groups.map((group,i)=>call(
  `select e."userId"||'|'||e."jobKey"||'|'||e.revision from (values ${group.map(({actor})=>"('"+actor+"'::uuid)").join(",")}) as x(u) cross join lateral public.take_due_shopee_account_video_events(u,3) e`,
  "luminar-due-account-"+i
)));
assert.ok(dueGroups.every(r=>r.ok));
assert.deepEqual(dueGroups.flatMap(r=>r.value.split("\n")).sort(),burstRows.map(r=>r.actor+"|"+r.k+"|1").sort());
assert.equal(read("select count(*) from luminar_media_internal.jobs where request_key='burst-fixture' and status='reserved' and claim_token is null and revision=1 and next_video_delivery_at>clock_timestamp()"),"500");
const lostEvent=burstRows[0];
const takeEvent=u=>`select "jobKey" from public.take_due_shopee_account_video_events('${u}',3)`;
assert.deepEqual(await call(takeEvent(lostEvent.actor),"luminar-event-before-due"),{ok:true,value:""});
// Simulate the persisted delivery delay elapsing without waiting 30 seconds.
// No attempt was claimed, so it is safe to deliver this exact same event.
fixture(`update luminar_media_internal.jobs set next_video_delivery_at=clock_timestamp()-interval '1 second' where job_key='${lostEvent.k}'`);
const repaired=await call('select "userId" from public.list_due_shopee_video_accounts(null,100)',"luminar-event-rediscovery");
assert.deepEqual(repaired,{ok:true,value:lostEvent.actor});
const eventRace=await Promise.all([call(takeEvent(lostEvent.actor),"luminar-event-duplicate-one"),call(takeEvent(lostEvent.actor),"luminar-event-duplicate-two")]);
assert.ok(eventRace.every(r=>r.ok));
assert.deepEqual(eventRace.map(r=>r.value).sort(),["",lostEvent.k]);
const eventDenied=await admissionRpc("take_due_shopee_account_video_events",{p_user:lostEvent.actor,p_limit:3},{apikey:anonKey,Authorization:"Bearer "+first.token});
assert.ok(!eventDenied.ok);await eventDenied.body?.cancel();
fixture(`update luminar_media_internal.jobs set next_video_delivery_at=clock_timestamp()-interval '1 second' where job_key='${lostEvent.k}'`);
const eventRest=await admissionRpc("take_due_shopee_account_video_events",{p_user:lostEvent.actor,p_limit:3});
assert.ok(eventRest.ok,"local account event RPC HTTP "+eventRest.status);
assert.deepEqual(await eventRest.json(),[{userId:lostEvent.actor,jobKey:lostEvent.k,revision:1}]);
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
console.log("Durable video events: 500 account-specific deliveries from reserved rows; lost wake rediscovered, repeat delivery fenced until due, exact same event replay, no debit.");
const scopedClaim=(u,k)=>`select public.claim_shopee_account_video_job('${u}','${k}',1)`;
assert.deepEqual(await call(scopedClaim(burstRows[0].actor,burstRows[1].k),"luminar-burst-foreign-claim"),{ok:true,value:""});
const burstResults=await Promise.all(groups.map((group,i)=>call(
  `select count(public.claim_shopee_account_video_job(u,k,1)) from (values ${group.map(({actor,k})=>"('"+actor+"'::uuid,'"+k+"')").join(",")}) as x(u,k)`,
  "luminar-500-burst-"+i
)));
assert.ok(burstResults.every(r=>r.ok&&r.value==="50"),"all ten independent groups must admit all accounts");
assert.equal(read("select count(*)||':'||count(distinct user_id) from luminar_media_internal.jobs where request_key='burst-fixture' and status='dispatching' and claim_token is not null"),"500:500");
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
assert.equal(read("select count(*) from luminar_media_internal.dispatches"),"4");
console.log("Synthetic burst: 500 independent accounts with 500 simultaneous outstanding claims; no global gate, no provider calls, no debits.");
fixture(`update luminar_media_internal.jobs set next_video_delivery_at=clock_timestamp()-interval '1 second' where job_key='${lostEvent.k}'`);
assert.deepEqual(await call(takeEvent(lostEvent.actor),"luminar-claimed-never-requeued"),{ok:true,value:""});
console.log("Claimed video remains non-deliverable after delivery delay; provider uncertainty never requeues.");


assert.equal(fixture("select luminar_media_internal.set_recovery_execution_mode('legacy','disabled')"),"t");
assert.equal(fixture("select luminar_media_internal.set_recovery_execution_mode('disabled','account')"),"t");

// Exercise account recovery while the real account mode is active, before
// the later 500-account incident scenario deliberately disables recovery.
// End-to-end image on B's independent wallet (one video remains reserved).
// The disposable-only image tariff is the existing fixture price of 30.
const imageCreateSql=`select public.create_shopee_affiliate_media_job('${capacityWorkspace}','${capacityUser}','${capacitySession}','flux-image-fixture','Produto ficticio','Beneficio sintetico','TikTok','image',null)`;
const imageGate="affiliate.shopee.image.generate";
// Earlier negative cases shut ALL gates; only video gates were reopened.
// Prove the fixture cannot reserve while image is disabled, then open
// only the image gate in this disposable CI database.
assert.equal(read(`select enabled from luminar_media_internal.release_gates where action_key='${imageGate}'`),"f");
assert.deepEqual(await call(imageCreateSql,"luminar-flux-create-disabled"),{ok:false,code:"42501"});
assert.equal(read("select count(*) from luminar_media_internal.jobs where request_key='flux-image-fixture'"),"0");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${capacityWorkspace}' and hub_key='affiliate'`),"10:40");
assert.equal(read(`select credits_per_use from public.workspace_hub_action_prices where hub_key='affiliate' and action_key='${imageGate}' and is_active`),"30");
fixture(`update luminar_media_internal.release_gates set enabled=true where action_key='${imageGate}'`);
const imageJob=await call(imageCreateSql,"luminar-flux-create");
assert.ok(imageJob.ok, "FLUX fixture creation failed: "+JSON.stringify(imageJob));
assert.match(imageJob.value,/^[a-f0-9]{64}$/);
const imageClaimResult=await call(claim(imageJob.value),"luminar-flux-claim");
assert.ok(imageClaimResult.ok&&imageClaimResult.value,"FLUX fixture claim failed: "+JSON.stringify(imageClaimResult));
const fluxClaim=JSON.parse(imageClaimResult.value);
assert.equal(fluxClaim.actionKey,"affiliate.shopee.image.generate");
assert.equal(fluxClaim.revision,2);
const fluxPrompt=["Crie uma imagem publicitária vertical de conceito editorial.",
  "Não invente características, preços, avaliações, logotipos ou textos promocionais.",
  "Produto: "+fluxClaim.productName,"Benefício informado: "+fluxClaim.benefit,"Canal editorial: "+fluxClaim.channel].join("\n");
const fluxBody=JSON.stringify({prompt:fluxPrompt,image_size:{width:576,height:1024},num_inference_steps:4,num_images:1,
  enable_safety_checker:true,output_format:"jpeg",sync_mode:false});
const fluxDigest=createHash("sha256").update(fluxBody).digest("hex");
const fluxBegin=`select public.begin_shopee_image_submission('${capacityUser}','${imageJob.value}','${uuid(fluxClaim.claimToken)}','fal-flux-schnell','${fluxDigest}')`;
assert.deepEqual(await call(fluxBegin,"luminar-flux-no-grant"),{ok:true,value:"f"});
assert.equal(read(`select count(*) from luminar_media_internal.dispatches where job_key='${imageJob.value}'`),"0");
const fluxBudget=budgetPlan([{accountId:capacityUser,jobKey:imageJob.value,provider:"fal-flux-schnell",requestSha256:fluxDigest}]);
assert.equal((await call(budgetSql(canonicalStudioPilotBudget(fluxBudget)),"luminar-budget-prior-understated",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets"),"1");
fluxBudget.priorExposureMicros=5000;
fluxBudget.budgetMicros=7000;
assert.equal((await call(budgetSql(canonicalStudioPilotBudget({...fluxBudget,projectRef:"b".repeat(20)})),"luminar-budget-project-mismatch",true)).code,"22023");
assert.equal(fixture(budgetSql(canonicalStudioPilotBudget(fluxBudget))),"t");
assert.equal(read("select revision from luminar_media_internal.pilot_budget_issuance"),"2");
assert.equal(read(`select maximum_micros from luminar_media_internal.pilot_budget_allocations where job_key='${imageJob.value}'`),"1000");
const imageIdentityJob={jobKey:imageJob.value,accountId:capacityUser,provider:"fal-flux-schnell",requestSha256:fluxDigest};
const imageIdentity=makeIdentity(imageIdentityJob);
assert.equal(fixture(recordIdentity(imageIdentityJob,imageIdentity)),imageIdentity.identitySha256);
const imageApproval=makeAccountApproval(imageIdentityJob,imageIdentity);
assert.equal(fixture(accountApprovalSql(imageApproval)),imageApproval.approvalSha256);
// The gate is rechecked at the submission transaction, even with a valid
// grant and active claim. Denial must not consume the single-use grant.
fixture(`update luminar_media_internal.release_gates set enabled=false where action_key='${imageGate}'`);
assert.deepEqual(await call(fluxBegin,"luminar-flux-grant-gate-closed"),{ok:true,value:"f"});
assert.equal(read(`select count(*) from luminar_media_internal.image_submission_grants where job_key='${imageJob.value}' and consumed_at is null`),"1");
assert.equal(read(`select count(*) from luminar_media_internal.dispatches where job_key='${imageJob.value}'`),"0");
fixture(`update luminar_media_internal.release_gates set enabled=true where action_key='${imageGate}'`);
assert.equal(read("select has_table_privilege('authenticated','luminar_media_internal.image_submission_grants','INSERT')"),"f");
assert.equal(read("select has_table_privilege('service_role','luminar_media_internal.image_submission_receipts','INSERT')"),"f");
assert.equal(read("select has_function_privilege('authenticated','public.begin_shopee_image_submission(uuid,text,uuid,text,text)','EXECUTE')"),"f");
assert.equal(read("select has_function_privilege('anon','public.record_shopee_image_submission_receipt(uuid,text,uuid,text,text,text,text)','EXECUTE')"),"f");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${capacityWorkspace}' and hub_key='affiliate'`),"40:40");
try{
  execFileSync("npm",["test","--","tests/unit/media-flux-image-pipeline-ci.test.ts"],{
   env:{...process.env,LUMINAR_IMAGE_PIPELINE_CI:"yes",LUMINAR_IMAGE_PIPELINE_USER:capacityUser,LUMINAR_IMAGE_PIPELINE_OTHER_USER:user,LUMINAR_IMAGE_PIPELINE_WORKSPACE:capacityWorkspace,LUMINAR_IMAGE_PIPELINE_OWNER_TOKEN:capacityAuth.access_token,LUMINAR_IMAGE_PIPELINE_OTHER_TOKEN:first.token,LUMINAR_IMAGE_PIPELINE_CLAIM:JSON.stringify(fluxClaim)},
   stdio:"inherit",timeout:150000
  });
}finally{
  fixture(`update luminar_media_internal.release_gates set enabled=false where action_key='${imageGate}'`);
}
assert.equal(read(`select count(*) from luminar_media_internal.image_submission_grants where job_key='${imageJob.value}' and consumed_at is not null`),"1");
assert.equal(read(`select count(*) from luminar_media_internal.image_submission_receipts r join luminar_media_internal.dispatches d using(job_key) where r.job_key='${imageJob.value}' and r.request_id=d.request_id and r.provider=d.provider and r.request_sha256='${fluxDigest}'`),"1");
assert.equal(read(`select status from luminar_media_internal.jobs where job_key='${imageJob.value}'`),"succeeded");
assert.equal(read(`select count(*) from public.workspace_hub_credit_ledger where workspace_id='${capacityWorkspace}' and entry_type='capture'`),"1");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${capacityWorkspace}' and hub_key='affiliate'`),"10:10");
assert.equal(read(`select reserved_credits::text||':'||balance_credits::text from public.workspace_hub_credit_accounts where workspace_id='${workspace}' and hub_key='affiliate'`),"20:40");
console.log("FLUX fixture: unique exact grant and private receipt, actual JPEG decode and Storage, one capture, other account unchanged.");
// All four exact grants have now been consumed by synthetic providers. A
// generation outcome alone is never proof of a cost or absence of cost.
const financialSnapshot=()=>read("select (select sum(balance_credits) from public.workspace_hub_credit_accounts)::text||':'||(select sum(reserved_credits) from public.workspace_hub_credit_accounts)::text||':'||(select count(*) from public.workspace_hub_credit_ledger)::text||':'||(select sum(maximum_micros) from luminar_media_internal.pilot_budget_allocations)::text");
const beforeFinancialReview=financialSnapshot();
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='possible_charge' and reported_micros is null"),"4");
assert.equal(read("select has_table_privilege('authenticated','luminar_media_internal.pilot_cost_reviews','SELECT')"),"f");
assert.equal(read("select has_table_privilege('service_role','luminar_media_internal.pilot_cost_review_status','SELECT')"),"f");
const reviewA=costReview(videoClaims[0].jobKey,videoBudgetJobs[0].provider,"ci-video-0",0);
const reviewB=costReview(videoClaims[1].jobKey,videoBudgetJobs[1].provider,"ci-video-1",1000);
const imgRequest=read(`select request_id from luminar_media_internal.dispatches where job_key='${imageJob.value}'`);
const reviewImage=costReview(imageJob.value,"fal-flux-schnell",uuid(imgRequest),1200);
// Prepare exact private GET contexts from the persisted jobs, with a separate
// administrative approval and a scope attestation; no real billing network.
const quoteBilling=x=>"'"+x.replaceAll("'","''")+"'";
const readWindow=()=>({
  start:pilotDate(-3600000),end:pilotDate(1000),expires:pilotDate(300000),
});
const billingApproval=(jobKey,accountId)=>({readId:randomUUID(),jobKey,accountId,
  projectRef:videoBudget.projectRef,scope:identityScope,
  scopeEvidence:sha256(randomUUID()),approval:sha256(randomUUID()),...readWindow()});
const billingPrepareSql=b=>"select luminar_media_internal.prepare_pilot_fal_billing_read("+
  [b.readId,b.jobKey,b.accountId,b.projectRef,b.scope,b.scopeEvidence,b.approval,b.start,b.end,b.expires].map(quoteBilling).join(",")+")";
const billingLoadSql=b=>"select luminar_media_internal.load_pilot_fal_billing_read("+
  [b.readId,b.jobKey,b.accountId,b.projectRef,b.scope].map(quoteBilling).join(",")+")";
const falVideoRead=billingApproval(videoClaims[1].jobKey,user);
const falImageRead=billingApproval(imageJob.value,capacityUser);
assert.equal((await call(billingPrepareSql(falVideoRead),"luminar-fal-read-service-denied")).code,"42501");
assert.equal((await call(billingLoadSql(falVideoRead),"luminar-fal-read-load-denied")).code,"42501");
assert.equal((await call(billingLoadSql(falVideoRead),"luminar-fal-read-not-issued",true)).code,"22023");
for(const [name,changed] of [
  ["foreign-owner",{accountId:capacityUser}],
  ["grok",{jobKey:videoClaims[0].jobKey}],
  ["wrong-project",{projectRef:"a".repeat(20)}],
  ["old-window",{start:pilotDate(-7200000),end:pilotDate(-3600000)}],
  ["expired",{expires:pilotDate(-1000)}],
  ["long-expiry",{expires:pilotDate(3600000)}],
  ["approval-reuse",{approval:read("select approval_sha256 from luminar_media_internal.pilot_budgets order by created_at limit 1")}],
  ["scope-evidence-as-approval",{approval:falVideoRead.scopeEvidence}],
  ["identity-scope-mismatch",{scope:sha256("wrong-pre-dispatch-scope")}],
]){
  assert.equal((await call(billingPrepareSql({...falVideoRead,...changed}),"luminar-fal-read-"+name,true)).code,"22023",name);
}
const concurrentRead=await Promise.all([call(billingPrepareSql(falVideoRead),"luminar-fal-read-first",true),
  call(billingPrepareSql(falVideoRead),"luminar-fal-read-replay",true)]);
assert.equal(concurrentRead.filter(r=>r.ok&&r.value==="t").length,1);
assert.equal(concurrentRead.filter(r=>r.ok&&r.value==="f").length,1);
assert.equal(fixture(billingPrepareSql(falImageRead)),"t");
for(const [b,provider,requestId,requestSha] of [
  [falVideoRead,"fal-minimax-h3-max","ci-video-1",videoBudgetJobs[1].requestSha256],
  [falImageRead,"fal-flux-schnell",imgRequest,fluxDigest],
]){
  const ctx=JSON.parse(fixture(billingLoadSql(b)));
  assert.deepEqual(ctx,{jobKey:b.jobKey,provider,requestId,requestSha256:requestSha,maximumMicros:1000,
    billingScopeSha256:b.scope,start:b.start,end:b.end});
  assert.deepEqual(JSON.parse(fixture("set timezone='America/Sao_Paulo';"+billingLoadSql(b))),ctx);
}
for(const [name,changed] of [
  ["foreign-owner",{accountId:capacityUser}],
  ["foreign-job",{jobKey:imageJob.value}],
  ["foreign-scope",{scope:sha256("foreign")}],
  ["foreign-project",{projectRef:"a".repeat(20)}],
]){
  assert.equal((await call(billingLoadSql({...falVideoRead,...changed}),"luminar-fal-load-"+name,true)).code,"22023");
}
assert.equal((await call(billingPrepareSql({...falVideoRead,readId:randomUUID(),approval:sha256(randomUUID()),scope:sha256("other")}),"luminar-fal-scope-change",true)).code,"22023");
assert.equal((await call(billingPrepareSql({...falVideoRead,approval:sha256(randomUUID())}),"luminar-fal-read-conflict",true)).code,"22023");
assert.equal((await call(billingPrepareSql({...falImageRead,readId:randomUUID(),approval:falVideoRead.approval}),"luminar-fal-read-reused-approval",true)).code,"23505");
// A changed dispatch fails the read and rolls back the synthetic mutation.
assert.equal((await call("update luminar_media_internal.dispatches set request_id='wrong-fixture' where job_key="+quoteBilling(falVideoRead.jobKey)+";"+billingLoadSql(falVideoRead),"luminar-fal-dispatch-drift",true)).code,"22023");
assert.equal(JSON.parse(fixture(billingLoadSql(falVideoRead))).requestId,"ci-video-1");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_scope_bindings"),"2");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_read_authorizations"),"2");
const identityLoadSql=b=>"select luminar_media_internal.load_pilot_fal_dispatch_identity("+
  [b.readId,b.jobKey,b.accountId,b.projectRef,b.scope].map(quoteBilling).join(",")+")";
assert.equal((await call(identityLoadSql(falVideoRead),"luminar-identity-load-denied")).code,"42501");
assert.equal((await call(identityLoadSql({...falVideoRead,accountId:capacityUser}),"luminar-identity-other-owner",true)).code,"22023");
assert.equal((await call(identityLoadSql({...falVideoRead,scope:sha256("wrong-scope")}),"luminar-identity-other-scope",true)).code,"22023");
for(const [b,e,job] of [[falVideoRead,videoIdentity,videoBudgetJobs[1]],[falImageRead,imageIdentity,imageIdentityJob]]){
  const loaded=JSON.parse(fixture(identityLoadSql(b)));
  assert.deepEqual(loaded.evidence,e.evidence);assert.equal(loaded.identitySha256,e.identitySha256);
  assert.ok(Date.parse(loaded.dispatchedAt)>=Date.parse(e.evidence.observedAt));
  assert.ok(Date.parse(loaded.dispatchedAt)-Date.parse(e.evidence.observedAt)<=60000);
  assert.equal((await call(recordIdentity(job,e),"luminar-identity-retroactive",true)).code,"22023");
}
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_dispatch_identities"),"2");
const approvalLoadSql=b=>"select luminar_media_internal.load_pilot_fal_account_approval("+[b.readId,b.jobKey,b.accountId,b.projectRef,b.scope].map(quoteBilling).join(",")+")";
assert.equal((await call(approvalLoadSql(falVideoRead),"luminar-account-approval-load-denied")).code,"42501");
assert.equal((await call(approvalLoadSql({...falVideoRead,accountId:capacityUser}),"luminar-account-approval-other-owner",true)).code,"22023");
assert.equal((await call(approvalLoadSql({...falVideoRead,scope:sha256("wrong-scope")}),"luminar-account-approval-other-scope",true)).code,"22023");
for(const [b,a] of [[falVideoRead,videoApproval],[falImageRead,imageApproval]]){
  const loaded=JSON.parse(fixture(approvalLoadSql(b)));
  assert.deepEqual(loaded,{reference:{readId:b.readId,jobKey:b.jobKey,userId:b.accountId,projectRef:b.projectRef,billingScopeSha256:b.scope},
    identitySha256:a.d.identitySha256,requestId:JSON.parse(fixture(billingLoadSql(b))).requestId,providerAccountSha256:a.d.providerAccountSha256,
    approvalSha256:a.approvalSha256,validFrom:a.d.validFrom,validUntil:a.d.validUntil});
  assert.equal((await call(accountApprovalSql(a),"luminar-account-approval-retroactive",true)).code,"22023");
}
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_account_approvals"),"2");
// Both jobs share the fixture key, despite separate account approvals.
const generationDigest=sha256("fixture-gen"),billingDigest=sha256("fixture-bill"),retirementEvidence=sha256("fixture-retirement-evidence");
const retirementDigest=(reason)=>sha256(JSON.stringify(["fal-credential-retirement-v1",generationDigest,reason,retirementEvidence]));
const retireSql=(reason="rotated",receipt=retirementDigest(reason))=>"select luminar_media_internal.retire_pilot_fal_credential("+
  [generationDigest,reason,retirementEvidence,receipt].map(quoteBilling).join(",")+")";
const pairSql=(g,b)=>"select luminar_media_internal.check_pilot_fal_credential_pair("+[g,b].map(quoteBilling).join(",")+")";
assert.equal(fixture(pairSql(generationDigest,billingDigest)),"t");
assert.equal((await call(retireSql(),"luminar-credential-service-denied")).code,"42501");
assert.equal((await call(retireSql("rotated",sha256("wrong")),"luminar-credential-wrong-digest",true)).code,"22023");
for(const b of [falVideoRead,falImageRead]){
  assert.equal((await call(retireSql()+";"+approvalLoadSql(b),"luminar-shared-credential-blocks-approval",true)).code,"22023");
}
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_credential_retirements"),"0");
// Revoke only the FLUX fixture after consumption; the other account and the
// independent historical financial evidence remain intact.
const imageRevocation=makeRevocation(imageApproval);
for(const [name,change] of [["owner",{userId:randomUUID()}],["project",{projectRef:"a".repeat(20)}],["scope",{billingScopeSha256:sha256("other") }],
 ["approval",{approvalSha256:sha256("wrong") }],["reason",{reason:"arbitrary"}],["source",{evidenceSha256:imageApproval.d.sourceEvidenceSha256}]]){
  assert.equal((await call(revokeApprovalSql(makeRevocation(imageApproval,change)),"luminar-account-revoke-"+name,true)).code,"22023",name);
}
assert.equal((await call(revokeApprovalSql({...imageRevocation,revocationSha256:sha256("tampered")}),"luminar-account-revoke-digest",true)).code,"22023");
const revokeReplays=await Promise.all([call(revokeApprovalSql(imageRevocation),"luminar-account-revoke-first",true),call(revokeApprovalSql(imageRevocation),"luminar-account-revoke-replay",true)]);
assert.equal(revokeReplays.filter(r=>r.ok&&r.value===imageRevocation.revocationSha256).length,2,JSON.stringify(revokeReplays));
assert.equal((await call(revokeApprovalSql(makeRevocation(imageApproval,{reason:"approval_withdrawn"})),"luminar-account-revoke-conflict",true)).code,"22023");
assert.equal((await call(approvalLoadSql(falImageRead),"luminar-account-revoked-load",true)).code,"22023");
const renewedImageRead=billingApproval(falImageRead.jobKey,falImageRead.accountId);
assert.equal((await call(billingPrepareSql(renewedImageRead)+";"+approvalLoadSql(renewedImageRead),"luminar-account-revoked-renewal",true)).code,"22023");
assert.equal(JSON.parse(fixture(approvalLoadSql(falVideoRead))).approvalSha256,videoApproval.approvalSha256);
assert.equal(JSON.parse(fixture(identityLoadSql(falImageRead))).identitySha256,imageIdentity.identitySha256);
assert.equal(JSON.parse(fixture(billingLoadSql(falImageRead))).requestId,imgRequest);
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_account_approvals"),"2");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_account_revocations"),"1");
assert.equal(read("select reason from luminar_media_internal.pilot_fal_account_revocations"),"credential_rotated");


assert.equal(financialSnapshot(),beforeFinancialReview);
// Financial custody uses the actual database-issued context, exact bytes,
 // and a digest-bound manifest. No provider or real evidence is contacted.
const custodyFor=(b,empty=false)=>{
  const ctx=JSON.parse(fixture(billingLoadSql(b)));
  const endpoint=ctx.provider==="fal-minimax-h3-max"?"minimax/h3-max/text-to-video":"fal-ai/flux/schnell";
  const rows=empty?[]:[{request_id:ctx.requestId,endpoint_id:endpoint,timestamp:ctx.start,
    cost_total:0.001000001,cost_estimate_nano_usd:1000001}];
  const bodies=empty?[JSON.stringify({billing_events:[],has_more:false,next_cursor:null})]:
    [" "+JSON.stringify({billing_events:rows,has_more:true,next_cursor:"next+/="})+"\n",
      JSON.stringify({billing_events:[],has_more:false,next_cursor:null})+" "];
  const pages=bodies.map((body,index)=>({cursor:index===0?null:"next+/=",sha256:sha256(body),byteLength:Buffer.byteLength(body)}));
  const manifest=JSON.stringify({version:1,readId:b.readId,context:ctx,outcome:empty?"no_billing_event":"candidate",pages});
  return {manifest,captureSha256:sha256(manifest),pagesHex:bodies.map(body=>Buffer.from(body).toString("hex"))};
};
const custodyRecordSql=(b,e)=>"select luminar_media_internal.record_pilot_fal_billing_capture("+
  [b.readId,b.jobKey,b.accountId,b.projectRef,b.scope,e.manifest,e.captureSha256,JSON.stringify(e.pagesHex)].map(quoteBilling).join(",")+")";
const custodyLoadSql=b=>"select luminar_media_internal.load_pilot_fal_billing_capture("+
  [b.readId,b.jobKey,b.accountId,b.projectRef,b.scope].map(quoteBilling).join(",")+")";
const videoCapture=custodyFor(falVideoRead),imageCapture=custodyFor(falImageRead,true);
assert.equal((await call(custodyRecordSql(falVideoRead,videoCapture),"luminar-custody-service-denied")).code,"42501");
assert.equal((await call(custodyLoadSql(falVideoRead),"luminar-custody-load-denied")).code,"42501");
assert.equal((await call(custodyLoadSql(falVideoRead),"luminar-custody-missing",true)).code,"22023");
const foreignManifest=JSON.stringify({...JSON.parse(videoCapture.manifest),context:JSON.parse(imageCapture.manifest).context});
for(const [name,e] of [
  ["bad-hash",{...videoCapture,captureSha256:"0".repeat(64)}],
  ["changed-bytes",{...videoCapture,pagesHex:[videoCapture.pagesHex[0]+"20",videoCapture.pagesHex[1]]}],
  ["missing-page",{...videoCapture,pagesHex:[videoCapture.pagesHex[0]]}],
  ["foreign-context",{...videoCapture,manifest:foreignManifest,captureSha256:sha256(foreignManifest)}],
]){
  assert.equal((await call(custodyRecordSql(falVideoRead,e),"luminar-custody-"+name,true)).code,"22023",name);
}
assert.equal((await call(custodyRecordSql({...falVideoRead,accountId:capacityUser},videoCapture),"luminar-custody-foreign-owner",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_captures"),"0");
const custodyReplay=await Promise.all([call(custodyRecordSql(falVideoRead,videoCapture),"luminar-custody-first",true),
  call(custodyRecordSql(falVideoRead,videoCapture),"luminar-custody-replay",true)]);
assert.equal(custodyReplay.filter(r=>r.ok&&r.value===videoCapture.captureSha256).length,2,JSON.stringify(custodyReplay));
assert.equal(fixture(custodyRecordSql(falImageRead,imageCapture)),imageCapture.captureSha256);
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(falVideoRead))),videoCapture);
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(falImageRead))),imageCapture);
assert.equal((await call(custodyLoadSql({...falVideoRead,accountId:capacityUser}),"luminar-custody-cross-owner",true)).code,"22023");
assert.equal((await call(custodyLoadSql({...falVideoRead,scope:sha256("foreign")}),"luminar-custody-cross-scope",true)).code,"22023");
const changedManifest=JSON.parse(videoCapture.manifest);
const changedBodies=[videoCapture.pagesHex[0],videoCapture.pagesHex[1]+"20"];
changedManifest.pages[1].sha256=sha256(Buffer.from(changedBodies[1],"hex"));
changedManifest.pages[1].byteLength++;
const changedText=JSON.stringify(changedManifest);
assert.equal((await call(custodyRecordSql(falVideoRead,{manifest:changedText,captureSha256:sha256(changedText),pagesHex:changedBodies}),
  "luminar-custody-conflict",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_captures"),"2");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_reviews"),"0");
assert.equal(financialSnapshot(),beforeFinancialReview);
// Renewal uses a different approval but cannot modify the original scope.
const shortRead={...falVideoRead,readId:randomUUID(),approval:sha256(randomUUID()),expires:pilotDate(20000)};
assert.equal(fixture(billingPrepareSql(shortRead)),"t");
assert.deepEqual(JSON.parse(fixture(billingLoadSql(shortRead))),JSON.parse(fixture(billingLoadSql(falVideoRead))));
const shortCapture=custodyFor(shortRead,true);
assert.equal(fixture(custodyRecordSql(shortRead,shortCapture)),shortCapture.captureSha256);
const shortImageRead={...falImageRead,readId:randomUUID(),approval:sha256(randomUUID()),expires:shortRead.expires};
assert.equal(fixture(billingPrepareSql(shortImageRead)),"t");
const shortImageCapture=custodyFor(shortImageRead,true);
assert.equal(fixture(custodyRecordSql(shortImageRead,shortImageCapture)),shortImageCapture.captureSha256);
const inventorySql=b=>"select luminar_media_internal.inspect_pilot_fal_capture_retention("+[b.readId,b.jobKey,b.accountId,b.projectRef,b.scope].map(quoteBilling).join(",")+")";
const inventory=b=>JSON.parse(fixture(inventorySql(b)));
const retentionPolicy=sha256("synthetic-approved-retention-policy");
const eligibleNow=()=>read("select to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')");
const retentionEvent=(b,c,revision,action,eligibleAt,overrides={})=>{
  const e={ref:b,captureSha256:c.captureSha256,revision,action,policy:action==="hold"?"":retentionPolicy,
    eligibleAt:action==="hold"?"":eligibleAt,evidence:sha256(randomUUID()),...overrides};
  e.params=[e.ref.readId,e.ref.jobKey,e.ref.accountId,e.ref.projectRef,e.ref.scope,e.captureSha256,e.revision,e.action,e.policy,e.eligibleAt,e.evidence];
  e.receipt=sha256(JSON.stringify(["fal-capture-retention-v1",...e.params]));
  return e;
};
const retentionSql=e=>"select luminar_media_internal.apply_pilot_fal_capture_retention("+[...e.params,e.receipt].map(x=>typeof x==="number"?String(x):quoteBilling(x)).join(",")+")";
const retentionRelease=retentionEvent(shortRead,shortCapture,0,"release",eligibleNow());
assert.equal(inventory(shortRead).state,"held");
assert.equal(inventory(shortRead).revision,0);
assert.ok(inventory(shortRead).rawBytes>0);
assert.equal((await call(inventorySql(shortRead),"luminar-retention-inventory-service-denied")).code,"42501");
assert.equal((await call(inventorySql({...shortRead,accountId:capacityUser}),"luminar-retention-inventory-foreign",true)).code,"22023");
assert.equal((await call(retentionSql(retentionRelease),"luminar-retention-service-denied")).code,"42501");
assert.equal((await call(retentionSql({...retentionRelease,receipt:sha256("tampered")}),"luminar-retention-digest",true)).code,"22023");
assert.equal((await call(retentionSql(retentionEvent(shortRead,shortCapture,0,"purge",retentionRelease.eligibleAt)),"luminar-retention-default-hold",true)).code,"22023");
assert.equal((await call(retentionSql(retentionEvent({...shortRead,accountId:capacityUser},shortCapture,0,"release",retentionRelease.eligibleAt)),"luminar-retention-foreign-owner",true)).code,"22023");
assert.equal((await call("update luminar_media_internal.pilot_fal_billing_captures set manifest=null,pages=null where read_id="+quoteBilling(shortRead.readId),"luminar-retention-direct-update",true)).code,"55000");
assert.equal(fixture(retentionSql(retentionRelease)),retentionRelease.receipt);
assert.equal(fixture(retentionSql(retentionRelease)),retentionRelease.receipt);
assert.equal(inventory(shortRead).state,"released");
const initialPurge=retentionEvent(shortRead,shortCapture,1,"purge",retentionRelease.eligibleAt);
assert.equal((await call(retentionSql(initialPurge),"luminar-retention-active-read",true)).code,"22023");
const competingHolds=[retentionEvent(shortRead,shortCapture,1,"hold",""),retentionEvent(shortRead,shortCapture,1,"hold","")];
const holdResults=await Promise.all(competingHolds.map((e,i)=>call(retentionSql(e),"luminar-retention-hold-"+i,true)));
assert.equal(holdResults.filter(r=>r.ok).length,1);
assert.equal(holdResults.filter(r=>r.code==="22023").length,1);
assert.equal(inventory(shortRead).state,"held");
assert.equal((await call(retentionSql(initialPurge),"luminar-retention-stale-purge",true)).code,"22023");
const secondRelease=retentionEvent(shortRead,shortCapture,2,"release",eligibleNow());
assert.equal(fixture(retentionSql(secondRelease)),secondRelease.receipt);
const finalPurge=retentionEvent(shortRead,shortCapture,3,"purge",secondRelease.eligibleAt);
const imgRelease=retentionEvent(shortImageRead,shortImageCapture,0,"release",eligibleNow());
assert.equal(fixture(retentionSql(imgRelease)),imgRelease.receipt);
const imgPurge=retentionEvent(shortImageRead,shortImageCapture,1,"purge",imgRelease.eligibleAt);

await sleep(20500);
assert.equal((await call(billingLoadSql(shortRead),"luminar-fal-read-expired",true)).code,"22023");
assert.equal((await call(custodyRecordSql(shortRead,shortCapture),"luminar-custody-expired",true)).code,"22023");
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(shortRead))),shortCapture);
assert.equal((await call(identityLoadSql(shortRead),"luminar-identity-expired-read",true)).code,"22023");
assert.equal((await call(approvalLoadSql(shortRead),"luminar-account-approval-expired-read",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_captures"),"4");
assert.equal((await call(retentionSql(finalPurge),"luminar-retention-no-cost-review",true)).code,"22023");
assert.equal(inventory(shortRead).state,"released");
assert.equal(JSON.parse(fixture(billingLoadSql(falVideoRead))).requestId,"ci-video-1");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_read_authorizations"),"4");
const retired=await Promise.all([call(retireSql(),"luminar-credential-first",true),call(retireSql(),"luminar-credential-replay",true)]);
assert.equal(retired.filter(r=>r.ok&&r.value===retirementDigest("rotated")).length,2,JSON.stringify(retired));
assert.equal((await call(retireSql("compromised"),"luminar-credential-conflict",true)).code,"22023");
assert.equal(fixture(pairSql(generationDigest,billingDigest)),"f");
assert.equal(fixture(pairSql(billingDigest,generationDigest)),"f");
assert.equal(fixture(pairSql(sha256("replacement"),billingDigest)),"t");
assert.equal((await call(approvalLoadSql(falVideoRead),"luminar-credential-retired-load",true)).code,"22023");
assert.equal(JSON.parse(fixture(identityLoadSql(falVideoRead))).identitySha256,videoIdentity.identitySha256);
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(falVideoRead))),videoCapture);
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_credential_retirements"),"1");

assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_reviews"),"0");
assert.equal(financialSnapshot(),beforeFinancialReview);
console.log("Fal billing read contexts: two exact independent accounts, private approvals, scope immutability, timezone-neutral replay, no charges or credits.");
assert.equal((await call(costReviewSql(reviewA),"luminar-cost-service-denied")).code,"42501");
for(const [name,changed] of [
  ["wrong-id",{requestId:"ci-video-1"}],
  ["wrong-provider",{provider:"fal-minimax-h3-max"}],
  ["wrong-currency",{currency:"BRL"}],
  ["negative",{amount:-1}],
  ["fraction",{amount:1.5}],
  ["bad-evidence",{evidenceSha:"invalid"}],
]){
  assert.equal((await call(costReviewSql({...reviewA,...changed}),"luminar-cost-"+name,true)).code,"22023",name);
}
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_reviews"),"0");
const replayCost=await Promise.all([call(costReviewSql(reviewA),"luminar-cost-first",true),call(costReviewSql(reviewA),"luminar-cost-replay",true)]);
assert.equal(replayCost.filter(r=>r.ok&&r.value==="t").length,1);
assert.equal(replayCost.filter(r=>r.ok&&r.value==="f").length,1);
assert.equal((await call(costReviewSql({...reviewA,amount:1}),"luminar-cost-conflict",true)).code,"22023");
assert.equal(fixture(costReviewSql(reviewB)),"t");
// The two fal engines share a billing namespace: the same statement line
// cannot be recorded twice, even for different models and accounts.
assert.equal((await call(costReviewSql({...reviewImage,chargeSha:reviewB.chargeSha}),"luminar-cost-duplicate-fal",true)).code,"23505");
assert.equal((await call(costReviewSql({...reviewImage,reviewId:reviewB.reviewId}),"luminar-cost-duplicate-review",true)).code,"23505");
assert.equal(fixture(costReviewSql(reviewImage)),"t");
// Purge only after exact, settled financial review. Another image has an
// unresolved overage; it remains protected even with an expired read.
assert.equal((await call(retentionSql(imgPurge),"luminar-retention-unresolved-overage",true)).code,"22023");
const wrongPolicyPurge=retentionEvent(shortRead,shortCapture,3,"purge",secondRelease.eligibleAt,{policy:sha256("wrong-policy")});
assert.equal((await call(retentionSql(wrongPolicyPurge),"luminar-retention-wrong-policy",true)).code,"22023");
const wrongDatePurge=retentionEvent(shortRead,shortCapture,3,"purge",new Date(Date.now()+3600000).toISOString());
assert.equal((await call(retentionSql(wrongDatePurge),"luminar-retention-wrong-date",true)).code,"22023");
const purgeResults=await Promise.all([call(retentionSql(finalPurge),"luminar-retention-purge-first",true),call(retentionSql(finalPurge),"luminar-retention-purge-replay",true)]);
assert.equal(purgeResults.filter(r=>r.ok&&r.value===finalPurge.receipt).length,2,JSON.stringify(purgeResults));
assert.deepEqual(inventory(shortRead),{captureSha256:shortCapture.captureSha256,revision:4,state:"purged",policySha256:retentionPolicy,
  eligibleAt:secondRelease.eligibleAt,eventSha256:finalPurge.receipt,rawBytes:0});
assert.equal((await call(custodyLoadSql(shortRead),"luminar-retention-raw-unavailable",true)).code,"22023");
assert.equal((await call(custodyRecordSql(shortRead,shortCapture),"luminar-retention-no-rehydrate",true)).code,"22023");
assert.equal((await call(retentionSql(retentionEvent(shortRead,shortCapture,4,"release",eligibleNow())),"luminar-retention-no-reopen",true)).code,"22023");
assert.equal(fixture(retentionSql(retentionRelease)),retentionRelease.receipt);
assert.equal(inventory(shortRead).state,"purged");
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(falVideoRead))),videoCapture);
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(falImageRead))),imageCapture);
assert.equal(inventory(falImageRead).state,"held");
assert.equal(inventory(shortImageRead).state,"released");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_capture_retention_events where action='purge'"),"1");
assert.equal(financialSnapshot(),beforeFinancialReview);

assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_reviews"),"3");
assert.equal(read("select sum(reported_micros) from luminar_media_internal.pilot_cost_reviews"),"2200");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='reviewed_within_cap'"),"2");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='reviewed_over_cap'"),"1");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='possible_charge'"),"1");
assert.equal((await call(budgetSql(canonicalStudioPilotBudget(budgetPlan(videoBudgetJobs))),"luminar-budget-block-overage",true)).code,"55000");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets"),"2");
assert.equal(financialSnapshot(),beforeFinancialReview);
console.log("Pilot costs: exact private review, duplicate reference denied across fal models, overage blocks new budgets; exposure and user wallets intact.");
// Explicit incident acceptance is not a refund, a new budget or a real
// provider charge. All prior reservations and positive overages stay held.
const resolutionSql=({jobKey,costReviewId,resolutionId,excess,evidenceSha,acceptanceSha})=>{
  const quote=x=>"'"+x.replaceAll("'","''")+"'";
  assert.match(String(excess),/^-?[0-9]+(?:\.[0-9]+)?$/);
  return "select luminar_media_internal.resolve_pilot_cost_overage("+[jobKey,costReviewId,resolutionId].map(quote).join(",")+","+excess+","+[evidenceSha,acceptanceSha].map(quote).join(",")+")";
};
const resolutionFor=(review,excess)=>({jobKey:review.jobKey,costReviewId:review.reviewId,
  resolutionId:randomUUID(),excess,evidenceSha:sha256(randomUUID()),acceptanceSha:sha256(randomUUID())});
const firstResolution=resolutionFor(reviewImage,200);
assert.equal((await call(resolutionSql(firstResolution),"luminar-overage-service-denied")).code,"42501");
for(const [name,changed] of [
  ["unknown-job",{jobKey:"0".repeat(64)}],["wrong-review",{costReviewId:reviewB.reviewId}],
  ["wrong-excess",{excess:199}],["zero",{excess:0}],["fraction",{excess:200.5}],
  ["reuse-evidence",{evidenceSha:reviewImage.evidenceSha}],["same-digests",{evidenceSha:firstResolution.acceptanceSha}],
  ["reuse-budget-approval",{acceptanceSha:read("select approval_sha256 from luminar_media_internal.pilot_budgets order by created_at limit 1")}],
]){
  assert.equal((await call(resolutionSql({...firstResolution,...changed}),"luminar-overage-"+name,true)).code,"22023",name);
}
assert.equal((await call(resolutionSql(resolutionFor(reviewB,1)),"luminar-overage-in-cap",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_resolutions"),"0");
const acceptRace=await Promise.all([call(resolutionSql(firstResolution),"luminar-overage-first",true),call(resolutionSql(firstResolution),"luminar-overage-replay",true)]);
assert.deepEqual(acceptRace.map(r=>r.value).sort(),["f","t"]);
assert.equal((await call(resolutionSql({...firstResolution,evidenceSha:sha256(randomUUID())}),"luminar-overage-conflict",true)).code,"22023");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_resolutions"),"1");
assert.equal(fixture(retentionSql(imgPurge)),imgPurge.receipt);
assert.equal(inventory(shortImageRead).state,"purged");
assert.equal(inventory(shortImageRead).rawBytes,0);
assert.equal((await call(custodyLoadSql(shortImageRead),"luminar-retention-image-raw-unavailable",true)).code,"22023");
assert.deepEqual(JSON.parse(fixture(custodyLoadSql(falImageRead))),imageCapture);
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_capture_retention_events where action='purge'"),"2");
assert.equal(read("select count(*) from luminar_media_internal.pilot_fal_billing_captures where manifest is null and pages is null"),"2");
assert.equal(financialSnapshot(),beforeFinancialReview);
console.log("Fal raw capture retention: default hold, exact releases, competing holds, expiry, reviewed settlement/overage, durable redacted tombstones, unrelated raw evidence and wallet intact.");

assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='reviewed_over_cap_accepted' and excess_micros=200"),"1");
assert.equal(read("select sum(reported_micros) from luminar_media_internal.pilot_cost_reviews"),"2200");
assert.equal(financialSnapshot(),beforeFinancialReview);
// Reuse already claimed synthetic accounts only for local, nonconsumed
// grants. The exact canonical Grok request is identical to the fixture;
// no generation is performed and no customer reservation is changed.
function carryPlan(index,prior){
  const job=burstRows[index];
  const plan=budgetPlan([{accountId:job.actor,jobKey:job.k,provider:videoBudgetJobs[0].provider,requestSha256:videoBudgetJobs[0].requestSha256}]);
  plan.priorExposureMicros=prior;plan.budgetMicros=prior+2000;
  return canonicalStudioPilotBudget(plan);
}
// Previous high-water was 7000, plus the accepted 200. No old approval
// or resolution digest can authorize another batch, and no under-declaration.
assert.equal((await call(budgetSql(carryPlan(0,7199)),"luminar-overage-understated",true)).code,"22023");
assert.equal((await call(budgetSql(carryPlan(0,7200),firstResolution.acceptanceSha),"luminar-overage-approval-reuse",true)).code,"22023");
assert.equal(fixture(budgetSql(carryPlan(0,7200))),"t");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets where recognized_overage_micros=200 and prior_exposure_micros=7200"),"1");
// A later exact statement creates a new incident; the old resolution cannot
// clear it, even though a fresh budget was issued between the two reviews.
const lateReview=costReview(videoClaims[2].jobKey,videoBudgetJobs[2].provider,"ci-video-2",1300);
assert.equal(fixture(costReviewSql(lateReview)),"t");
assert.equal((await call(budgetSql(carryPlan(1,9500)),"luminar-overage-later-blocks",true)).code,"55000");
const lateResolution=resolutionFor(lateReview,300);
assert.equal((await call(resolutionSql({...lateResolution,acceptanceSha:firstResolution.acceptanceSha}),"luminar-overage-duplicate-acceptance",true)).code,"23505");
assert.equal(fixture(resolutionSql(lateResolution)),"t");
// 9200 includes the first 200; only the *new* 300 belongs in the floor.
assert.equal((await call(budgetSql(carryPlan(1,9499)),"luminar-overage-late-understated",true)).code,"22023");
assert.equal(fixture(budgetSql(carryPlan(1,9500))),"t");
assert.equal(fixture(budgetSql(carryPlan(2,11500))),"t"); // no double counting
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets"),"5");
assert.equal(read("select count(*) from luminar_media_internal.pilot_budgets where recognized_overage_micros=500"),"2");
assert.equal(read("select sum(excess_micros) from luminar_media_internal.pilot_cost_resolutions"),"500");
assert.equal(read("select sum(reported_micros) from luminar_media_internal.pilot_cost_reviews"),"3500");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='reviewed_over_cap'"),"0");
assert.equal(read("select count(*) from luminar_media_internal.pilot_cost_review_status where cost_state='reviewed_over_cap_accepted'"),"2");
assert.equal(read("select count(*) from luminar_media_internal.video_submission_grants where consumed_at is null"),"3");
assert.equal(financialSnapshot().split(":").slice(0,3).join(":"),beforeFinancialReview.split(":").slice(0,3).join(":"));
assert.equal(read("select sum(maximum_micros) from luminar_media_internal.pilot_budget_allocations"),"7000");
console.log("Pilot overage resolution: independent evidence, exact replay, new excess re-blocks, prior exposure carries each excess once; three nonconsumed grants, no customer debit.");





// Each of these same 500 accounts has an independent durable recovery lane.
// Acquire them through ten simultaneous DB connections; no provider or debits.
fixture("insert into luminar_media_internal.account_recovery_admission(user_id,enabled) select user_id,true from luminar_media_internal.jobs where request_key='burst-fixture'");
const recoveryUsers=read("select user_id from luminar_media_internal.jobs where request_key='burst-fixture' order by user_id").split("\n");
assert.equal(recoveryUsers.length,500);
const recoveryGroups=Array.from({length:10},(_,i)=>recoveryUsers.slice(i*50,(i+1)*50));
const recoveryResults=await Promise.all(recoveryGroups.map((group,i)=>call(
  `select count(public.acquire_shopee_media_account_recovery_admission(u)) from unnest(array[${group.map(u=>"'"+uuid(u)+"'").join(",")}]::uuid[]) as x(u)`,
  "luminar-recovery-500-"+i
)));
assert.ok(recoveryResults.every(r=>r.ok&&r.value==="50"),"all recovery lanes must acquire");
assert.equal(read("select count(*)||':'||count(distinct token) from luminar_media_internal.account_recovery_admission where token is not null"),"500:500");
const ra=recoveryUsers[0],rb=recoveryUsers[1];
const raToken=uuid(read(`select token from luminar_media_internal.account_recovery_admission where user_id='${ra}'`));
const rbToken=uuid(read(`select token from luminar_media_internal.account_recovery_admission where user_id='${rb}'`));
const accountComplete=(u,t)=>`select public.complete_shopee_media_account_recovery_admission('${u}','${t}','sweep',null)`;
assert.deepEqual(await call(accountComplete(rb,raToken),"luminar-recovery-cross-account"),{ok:true,value:"f"});
assert.deepEqual(await call(accountComplete(rb,rbToken),"luminar-recovery-b-complete"),{ok:true,value:"t"});
assert.equal(read(`select token from luminar_media_internal.account_recovery_admission where user_id='${ra}'`),raToken);
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
console.log("Account recovery burst: 500 distinct durable tokens, B completes while A remains held, cross-account token rejected; no provider calls or debit.");

// Recover a single orphaned lane using an attested incident. The 498 other
// held lanes are not modified. Two independent owner calls contend on A only.
const laneHash=createHash("sha256").update(raToken).digest("hex");
const laneIncident=randomUUID();
const laneStopped=fixture("select clock_timestamp()::text");
assert.match(laneStopped,/^[0-9:. +-]+$/);
const laneRecovery=`select luminar_media_internal.recover_orphaned_account_admission('${ra}','${laneIncident}','${laneHash}','${"e".repeat(64)}','worker_terminated','${laneStopped}'::timestamptz)`;
assert.deepEqual(await call(laneRecovery,"luminar-lane-worker-denied"),{ok:false,code:"42501"});
assert.deepEqual(await call(laneRecovery,"luminar-lane-must-pause",true),{ok:false,code:"55000"});
fixture(`update luminar_media_internal.account_recovery_admission set enabled=false,after_key=repeat('d',64),failures=2,next_eligible_at=clock_timestamp()+interval '5 minutes' where user_id='${ra}'`);
const laneRace=await barrierRace(laneRecovery,laneRecovery,`select 1 from luminar_media_internal.account_recovery_admission where user_id='${ra}' for update`,true);
assert.ok(laneRace.every(r=>r.ok));
assert.deepEqual(laneRace.map(r=>r.value).sort(),["already_recovered","recovered"]);
assert.equal(read(`select count(*) from luminar_media_internal.account_recovery_admission_incidents where incident_id='${laneIncident}' and user_id='${ra}' and slot_sha256='${laneHash}'`),"1");
assert.equal(read(`select count(*) from luminar_media_internal.account_recovery_admission where user_id='${ra}' and token is null and not enabled and after_key=repeat('d',64) and failures=2 and next_eligible_at>clock_timestamp()+interval '4 minutes'`),"1");
assert.equal(read("select count(*) from luminar_media_internal.account_recovery_admission where token is not null and enabled"),"498");
assert.deepEqual(await call(accountComplete(ra,raToken),"luminar-lane-stale-completion"),{ok:true,value:"f"});
const rc=recoveryUsers[2];
const rcToken=uuid(read(`select token from luminar_media_internal.account_recovery_admission where user_id='${rc}'`));
assert.deepEqual(await call(accountComplete(rc,rcToken),"luminar-lane-other-completes"),{ok:true,value:"t"});
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
fixture("update luminar_media_internal.recovery_admission set enabled=true,next_eligible_at=clock_timestamp()-interval '1 second'");
assert.deepEqual(await call("select public.acquire_shopee_media_recovery_admission()","luminar-mode-legacy-denied"),{ok:true,value:""});
assert.deepEqual(await call("select * from public.list_shopee_media_recovery_jobs(10,null)","luminar-mode-legacy-scan-denied"),{ok:false,code:"55000"});
assert.equal(fixture("select luminar_media_internal.set_recovery_execution_mode('account','disabled')"),"t");
assert.deepEqual(await call("select luminar_media_internal.set_recovery_execution_mode('disabled','legacy')","luminar-mode-live-tokens",true),{ok:false,code:"55000"});
assert.deepEqual(await call(accountComplete(recoveryUsers[3],uuid(read(`select token from luminar_media_internal.account_recovery_admission where user_id='${recoveryUsers[3]}'`))),"luminar-mode-drain"),{ok:true,value:"t"});
assert.deepEqual(await call(`select public.acquire_shopee_media_account_recovery_admission('${rb}')`,"luminar-mode-disabled-account"),{ok:true,value:""});
console.log("Recovery mode exclusion: legacy scan/acquire blocked, disabled drains tracked tokens, activation blocked while tokens live.");
console.log("Account incident isolation: two contended owner calls, one immutable incident, 498 other live lanes unaffected, separate account completes, no wallet mutation.");


// Persist synthetic intent and receipt for all 500 scoped claims. No provider
// HTTP requests. This disposable registry is removed with the CI stack.
const dispatchRows=read("select user_id||'|'||job_key||'|'||claim_token from luminar_media_internal.jobs where request_key='burst-fixture' order by job_key").split("\n").map(line=>{
  const [actor,k,token]=line.split("|");uuid(actor);uuid(token);assert.match(k,/^[a-f0-9]{64}$/);return {actor,k,token};
});
const provider="grok-imagine-video-1.5-lite";
const [da,db]=dispatchRows;
const beginAccount=(u,k,t,p=provider)=>`select public.begin_shopee_account_video_dispatch('${u}','${k}','${t}','${p}')`;
assert.deepEqual(await call(beginAccount(da.actor,db.k,db.token),"luminar-dispatch-wrong-account"),{ok:false,code:"42501"});
assert.deepEqual(await call(beginAccount(da.actor,da.k,da.token,"fal-minimax-h3-max"),"luminar-dispatch-wrong-provider"),{ok:false,code:"42501"});
// Same job race: exactly one transaction may register the intent.
const accountDuplicate=await Promise.all([call(beginAccount(da.actor,da.k,da.token),"luminar-account-intent-one"),call(beginAccount(da.actor,da.k,da.token),"luminar-account-intent-two")]);
assert.ok(accountDuplicate.every(r=>r.ok));
assert.deepEqual(accountDuplicate.map(r=>r.value).sort(),["f","t"]);
const deniedDispatch=await admissionRpc("begin_shopee_account_video_dispatch",{p_user:db.actor,p_key:db.k,p_claim:db.token,p_provider:provider},{apikey:anonKey,Authorization:"Bearer "+first.token});
assert.ok(!deniedDispatch.ok);await deniedDispatch.body?.cancel();
const dispatchGroups=Array.from({length:10},(_,i)=>dispatchRows.slice(i*50,(i+1)*50));
const dispatchValues=group=>group.map(({actor,k,token})=>"('"+actor+"'::uuid,'"+k+"','"+token+"'::uuid)").join(",");
const begins=await Promise.all(dispatchGroups.map((group,i)=>call(
  `select count(*) filter(where public.begin_shopee_account_video_dispatch(u,k,t,'${provider}')) from (values ${dispatchValues(group)}) as x(u,k,t)`, "luminar-account-intent-"+i)));
assert.ok(begins.every((r,i)=>r.ok&&r.value===(i===0?"49":"50")));
const binds=await Promise.all(dispatchGroups.map((group,i)=>call(
  `select count(*) filter(where public.bind_shopee_account_video_dispatch(u,k,2,t,'${provider}','ci-'||k)) from (values ${dispatchValues(group)}) as x(u,k,t)`, "luminar-account-bind-"+i)));
assert.ok(binds.every(r=>r.ok&&r.value==="50"));
assert.equal(read("select count(*)||':'||count(distinct d.request_id) from luminar_media_internal.dispatches d join luminar_media_internal.jobs j using(job_key) where j.request_key='burst-fixture'"),"500:500");
const restReplay=await admissionRpc("bind_shopee_account_video_dispatch",{p_user:da.actor,p_key:da.k,p_revision:2,p_claim:da.token,p_provider:provider,p_request:"ci-"+da.k});
assert.ok(restReplay.ok);assert.equal(await restReplay.json(),false);
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
console.log("Account dispatch burst: 500 scoped intents and unique synthetic receipts, duplicate intent and cross-account/provider rejected, no provider HTTP or debit.");

// Capacity of the private quota primitive itself: 500 distinct actor rows,
// not 500 real Storage requests or network throughput. The public admission
// is separately tested with real authenticated HTTP/Storage above.
const budgetGroups=await Promise.all(groups.map((group,i)=>call(
  `select count(*) filter(where luminar_media_library.consume_download_budget(u,52428800)) from unnest(array[${group.map(({actor})=>"'"+uuid(actor)+"'").join(",")}]::uuid[]) as x(u)`,
  "luminar-download-budget-"+i,true)));
assert.ok(budgetGroups.every(r=>r.ok&&r.value==="50"));
assert.equal(read("select count(*) from luminar_media_library.download_budget b join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and b.requests=1 and b.admitted_bytes=52428800"),"500");
const budgetA=burstRows[0].actor,budgetB=burstRows[1].actor;
// Seed the row above, then hold precisely A's lock. B must complete while
// A is still blocked; same-account contenders can consume only one 50 MiB.
const budgetHolder=spawn("docker",args,{stdio:["pipe","pipe","pipe"]});
let budgetOutput="";
budgetHolder.stdout.on("data",chunk=>{budgetOutput+=chunk;});
budgetHolder.stderr.resume();
budgetHolder.stdin.on("error",()=>{});
const budgetEnded=new Promise((resolve,reject)=>{
  budgetHolder.on("error",reject);
  budgetHolder.on("exit",code=>code===0?resolve():reject(new Error("Budget holder failed")));
});
budgetEnded.catch(()=>{});
const budgetCall=u=>`select luminar_media_library.consume_download_budget('${u}',52428800)`;
let budgetPending=[];
try {
  budgetHolder.stdin.write(`begin; select 1 from luminar_media_library.download_budget where user_id='${budgetA}' for update;\n\\echo budget-ready\n`);
  for(let i=0;i<100&&!budgetOutput.includes("budget-ready");i++)await sleep(100);
  assert.ok(budgetOutput.includes("budget-ready"));
  budgetPending=[call(budgetCall(budgetA),"luminar-budget-a1",true),call(budgetCall(budgetA),"luminar-budget-a2",true)];
  for(const promise of budgetPending)promise.catch(()=>{});
  let waiting=false;
  for(let i=0;i<100;i++){
    if(read("select count(*) from pg_stat_activity where application_name in ('luminar-budget-a1','luminar-budget-a2') and wait_event_type='Lock'")==="2"){waiting=true;break;}
    await sleep(100);
  }
  assert.ok(waiting);
  assert.deepEqual(await call(budgetCall(budgetB),"luminar-budget-b",true),{ok:true,value:"t"});
  assert.equal(read(`select requests from luminar_media_library.download_budget where user_id='${budgetA}'`),"1");
  budgetHolder.stdin.end("commit;\n");
  await budgetEnded;
  const results=await Promise.all(budgetPending);
  assert.ok(results.every(r=>r.ok));
  assert.deepEqual(results.map(r=>r.value).sort(),["f","t"]);
}finally{
  if(!budgetHolder.stdin.destroyed&&!budgetHolder.stdin.writableEnded)budgetHolder.stdin.end("rollback;\n");
  await budgetEnded.catch(()=>{});
  await Promise.allSettled(budgetPending);
}
assert.equal(read("select count(*) from luminar_media_library.download_budget b join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and b.requests=1"),"498");
assert.equal(read("select count(*) from luminar_media_library.download_budget b join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and b.requests=2 and b.admitted_bytes=104857600"),"2");
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
console.log("Download budget: 500 independent account rows; B admitted while A held, exactly one of two A requests admitted, 498 untouched, no credit mutation.");

// 500 service-only application delivery slots. No provider/Storage load claim.
const slotRows=burstRows.map(({actor})=>({actor,token:randomUUID()}));
const slotGroups=Array.from({length:10},(_,i)=>slotRows.slice(i*50,(i+1)*50));
const slotValues=group=>group.map(({actor,token})=>"('"+uuid(actor)+"'::uuid,'"+uuid(token)+"'::uuid)").join(",");
const slotAcquired=await Promise.all(slotGroups.map((group,i)=>call(
  `select count(*) filter(where public.acquire_shopee_media_delivery_slot(u,t)) from (values ${slotValues(group)}) as x(u,t)`,
  "luminar-delivery-slot-"+i)));
assert.ok(slotAcquired.every(r=>r.ok&&r.value==="50"));
assert.equal(read("select count(*) from luminar_media_delivery.account_slots a join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and a.token_a is not null and a.token_b is null"),"500");
const slotA=slotRows[0],slotB=slotRows[1];
const sa2=randomUUID(),sa3=randomUUID(),sb2=randomUUID();
const acquireSlot=(u,t)=>`select public.acquire_shopee_media_delivery_slot('${u}','${t}')`;
const releaseSlot=(u,t)=>`select public.release_shopee_media_delivery_slot('${u}','${t}')`;
// Both A candidates wait on A's own row; B commits before the lock is lifted.
const slotHolder=spawn("docker",args,{stdio:["pipe","pipe","pipe"]});
let slotOutput="";
slotHolder.stdout.on("data",chunk=>{slotOutput+=chunk;});
slotHolder.stderr.resume();
slotHolder.stdin.on("error",()=>{});
const slotEnded=new Promise((resolve,reject)=>{
  slotHolder.on("error",reject);
  slotHolder.on("exit",code=>code===0?resolve():reject(new Error("Delivery slot holder failed")));
});
slotEnded.catch(()=>{});
let slotPending=[];
try{
  slotHolder.stdin.write(`begin; select 1 from luminar_media_delivery.account_slots where user_id='${slotA.actor}' for update;\n\\echo slot-ready\n`);
  for(let i=0;i<100&&!slotOutput.includes("slot-ready");i++)await sleep(100);
  assert.ok(slotOutput.includes("slot-ready"));
  slotPending=[call(acquireSlot(slotA.actor,sa2),"luminar-slot-a1"),call(acquireSlot(slotA.actor,sa3),"luminar-slot-a2")];
  for(const promise of slotPending)promise.catch(()=>{});
  let waiting=false;
  for(let i=0;i<100;i++){
    if(read("select count(*) from pg_stat_activity where application_name in ('luminar-slot-a1','luminar-slot-a2') and wait_event_type='Lock'")==="2"){waiting=true;break;}
    await sleep(100);
  }
  assert.ok(waiting);
  assert.deepEqual(await call(acquireSlot(slotB.actor,sb2),"luminar-slot-b"),{ok:true,value:"t"});
  assert.equal(read(`select token_b is null from luminar_media_delivery.account_slots where user_id='${slotA.actor}'`),"t");
  slotHolder.stdin.end("commit;\n");
  await slotEnded;
  const results=await Promise.all(slotPending);
  assert.ok(results.every(r=>r.ok));
  assert.deepEqual(results.map(r=>r.value).sort(),["f","t"]);
}finally{
  if(!slotHolder.stdin.destroyed&&!slotHolder.stdin.writableEnded)slotHolder.stdin.end("rollback;\n");
  await slotEnded.catch(()=>{});
  await Promise.allSettled(slotPending);
}
assert.deepEqual(await call(releaseSlot(slotB.actor,slotA.token),"luminar-slot-foreign"),{ok:true,value:"f"});
assert.deepEqual(await call(releaseSlot(slotA.actor,slotA.token),"luminar-slot-release"),{ok:true,value:"t"});
const replacement=randomUUID();
assert.deepEqual(await call(acquireSlot(slotA.actor,replacement),"luminar-slot-replace"),{ok:true,value:"t"});
assert.deepEqual(await call(releaseSlot(slotA.actor,slotA.token),"luminar-slot-stale"),{ok:true,value:"f"});
assert.equal(read("select count(*) from luminar_media_delivery.account_slots a join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and a.token_a is not null and a.token_b is null"),"498");
assert.equal(read("select count(*) from luminar_media_delivery.account_slots a join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and a.token_a is not null and a.token_b is not null"),"2");
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
console.log("Delivery slots: 500 independent service admissions; B admitted while A held, one of two A contenders admitted, stale/foreign release denied, 498 unchanged; no credit mutation.");

 // Admin recovery is serialized on A only; two incident replays converge.
const pauseDelivery=(u,r,v)=>`select luminar_media_delivery.set_account_pause('${u}',${r},${v})`;
assert.deepEqual(await call(pauseDelivery(slotA.actor,0,true),"luminar-recovery-pause",true),{ok:true,value:"t"});
const healthy=read(`select token_b from luminar_media_delivery.account_slots where user_id='${slotA.actor}'`);
const deliveryStopped=read("select clock_timestamp()");
assert.match(deliveryStopped,/^[0-9.: +\-]+$/);
const deliveryIncident=randomUUID(), deliveryHash=createHash("sha256").update(replacement).digest("hex");
const recoverySql=`select luminar_media_delivery.recover_orphaned_slot('${slotA.actor}',1,'${deliveryIncident}','${deliveryHash}','${"a".repeat(64)}','worker_terminated','${deliveryStopped}')`;
const deliveryHolder=spawn("docker",args,{stdio:["pipe","pipe","pipe"]});
let deliveryOutput="",deliveryPending=[];
deliveryHolder.stdout.on("data",chunk=>{deliveryOutput+=chunk;});
deliveryHolder.stderr.resume();
deliveryHolder.stdin.on("error",()=>{});
const deliveryEnded=new Promise((resolve,reject)=>{
  deliveryHolder.on("error",reject);
  deliveryHolder.on("exit",code=>code===0?resolve():reject(new Error("Recovery holder failed")));
});
deliveryEnded.catch(()=>{});
try{
  deliveryHolder.stdin.write(`begin; select 1 from luminar_media_delivery.account_slots where user_id='${slotA.actor}' for update;\n\\echo recovery-ready\n`);
  for(let i=0;i<100&&!deliveryOutput.includes("recovery-ready");i++)await sleep(100);
  assert.ok(deliveryOutput.includes("recovery-ready"));
  deliveryPending=[call(recoverySql,"luminar-delivery-recovery-a1",true),call(recoverySql,"luminar-delivery-recovery-a2",true)];
  for(const promise of deliveryPending)promise.catch(()=>{});
  let waiting=false;
  for(let i=0;i<100;i++){
    if(read("select count(*) from pg_stat_activity where application_name in ('luminar-delivery-recovery-a1','luminar-delivery-recovery-a2') and wait_event_type='Lock'")==="2"){waiting=true;break;}
    await sleep(100);
  }
  assert.ok(waiting);
  assert.deepEqual(await call(releaseSlot(slotB.actor,sb2),"luminar-delivery-recovery-b"),{ok:true,value:"t"});
  assert.deepEqual(await call(acquireSlot(slotB.actor,randomUUID()),"luminar-delivery-recovery-b2"),{ok:true,value:"t"});
  deliveryHolder.stdin.end("commit;\n");
  await deliveryEnded;
  const results=await Promise.all(deliveryPending);
  assert.ok(results.every(r=>r.ok));
  assert.deepEqual(results.map(r=>r.value).sort(),["already_recovered","recovered"]);
}finally{
  if(!deliveryHolder.stdin.destroyed&&!deliveryHolder.stdin.writableEnded)deliveryHolder.stdin.end("rollback;\n");
  await deliveryEnded.catch(()=>{});
  await Promise.allSettled(deliveryPending);
}
assert.equal(read(`select (paused and token_a is null and token_b='${healthy}') from luminar_media_delivery.account_slots where user_id='${slotA.actor}'`),"t");
assert.equal(read(`select count(*) from luminar_media_delivery.recovery_incidents where incident_id='${deliveryIncident}'`),"1");
assert.deepEqual(await call(pauseDelivery(slotA.actor,1,false),"luminar-recovery-resume",true),{ok:true,value:"t"});
assert.deepEqual(await call(acquireSlot(slotA.actor,replacement),"luminar-recovery-old"),{ok:true,value:"f"});
assert.deepEqual(await call(acquireSlot(slotA.actor,randomUUID()),"luminar-recovery-new"),{ok:true,value:"t"});
assert.equal(read("select count(*) from luminar_media_delivery.account_slots a join luminar_media_internal.jobs j using(user_id) where j.request_key='burst-fixture' and a.token_a is not null and a.token_b is null and not a.paused"),"498");
assert.equal(read("select count(*) from public.workspace_hub_credit_accounts a join luminar_media_internal.jobs j on j.workspace_id=a.workspace_id where j.request_key='burst-fixture' and a.hub_key='affiliate' and balance_credits=10 and reserved_credits=10"),"500");
console.log("Delivery recovery: one account paused, duplicate incident converged, B completed while A was locked, 498 other rows unaffected, no credit mutation.");
