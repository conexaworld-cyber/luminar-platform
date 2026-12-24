// Disposable local stack only. Never use actual provider credentials or call Shopee.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";

assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.LUMINAR_DISPOSABLE_DB, "yes");
const project = "luminar-platform-ci";
assert.equal(JSON.parse(readFileSync("supabase/config.jsonc", "utf8")).project_id, project);
const env = execFileSync("supabase", ["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
const value = key => env.split("\n").find(line=>line.startsWith(key+"="))?.split("=").slice(1).join("=").replace(/^"|"$/g,"");
const base = value("API_URL");
assert.ok(["http://127.0.0.1:54321","http://localhost:54321"].includes(base));
const secret = value("SECRET_KEY");
const publishable = value("PUBLISHABLE_KEY") || value("ANON_KEY");
assert.ok(secret?.startsWith("sb_secret_") && publishable);
const fixture = sql => execFileSync("docker",["exec","-i","supabase_db_"+project,"psql","-XqAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],{input:sql,encoding:"utf8"}).trim();
const a = "a".repeat(64), b = "b".repeat(64), absent = "c".repeat(64);
assert.equal(fixture("select to_regprocedure('public.reserve_shopee_app_request(text)') is not null"),"t","canonical migration must be installed by reset");
assert.equal(fixture("select count(*) from luminar_shopee_quota_internal.app_policies"),"0","migration must not seed production policy");
fixture(`insert into luminar_shopee_quota_internal.app_policies(app_fingerprint,enabled) values ('${a}',true),('${b}',true);
insert into luminar_shopee_quota_internal.attempts(app_fingerprint,reserved_at)
select '${a}',clock_timestamp() from generate_series(1,5501);`);
const call = async (app,key=secret) => {
  const r = await fetch(base+"/rest/v1/rpc/reserve_shopee_app_request",{
    method:"POST",redirect:"error",headers:{apikey:key,"Content-Type":"application/json"},
    body:JSON.stringify({p_app_fingerprint:app}),signal:AbortSignal.timeout(15000)
  });
  return {ok:r.ok,status:r.status,body:await r.json()};
};
let ready = false;
for (let i=0;i<30;i++){
  const r=await call(absent);
  if(r.ok){assert.equal(r.body,false);ready=true;break;}
  assert.ok(["PGRST202","PGRST204"].includes(r.body.code),"unexpected schema discovery response");
  await pause(250);
}
assert.ok(ready,"disposable schema reload");
assert.equal((await call(a,publishable)).ok,false,"public key cannot consume shared provider quota");
// 500 synthetic admissions, 20 concurrent independent REST lanes. Seed 5501
// recent attempts so the exact 6000 boundary is reached under contention.
const lanes=await Promise.all(Array.from({length:20},async()=>{
  const results=[];
  for(let i=0;i<25;i++){
    const r=await call(a);
    assert.ok(r.ok && typeof r.body==="boolean","unexpected reservation response: "+r.status);
    results.push(r.body);
  }
  return results;
}));
assert.equal(lanes.flat().filter(Boolean).length,499);
assert.equal(fixture(`select count(*) from luminar_shopee_quota_internal.attempts where app_fingerprint='${a}';`),"6000");
assert.deepEqual(await call(a),{ok:true,status:200,body:false});
assert.deepEqual(await call(b),{ok:true,status:200,body:true});
console.log("Shopee AppID quota: 500 synthetic REST reservations, 499 admitted, 1 denied at 6000; separate AppID independent; browser key denied; zero provider calls.");
