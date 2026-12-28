// CI only: real local Auth/REST/Vault, no real Shopee API or credentials.
// Bundled app modules are unchanged except Next's request cookie adapter.
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {setTimeout as pause} from "node:timers/promises";
import {build} from "esbuild";

async function compile() {
  const result=await build({
    stdin:{resolveDir:process.cwd(),loader:"ts",contents:`
      export {runWithCookies} from "next/headers";
      export {createSupabaseServerClient} from "./src/lib/supabase/server";
      export {resolveShopeeEnrollmentAccess,enrollShopeeAffiliateForSession} from "./src/lib/affiliate/shopee-enrollment-session";
      export {generateGarimpoAffiliateLinks,generateManualShopeeAffiliateLink,generateLegacyPersonalShopeeLink} from "./src/app/actions/shopee-garimpo-links";
      export {listShopeeLinkHistoryForSession} from "./src/lib/affiliate/shopee-link-history";
      export {listManagedShopeeLinksForSession,manageShopeeLinkForSession} from "./src/lib/affiliate/shopee-link-management";
    `},
    bundle:true,write:false,platform:"node",format:"cjs",packages:"external",
    plugins:[{name:"ci-request-context",setup(b){
      b.onResolve({filter:/^(next\/headers|server-only)$/},a=>({path:a.path,namespace:"ci"}));
      b.onLoad({filter:/.*/,namespace:"ci"},a=>({loader:"js",contents:a.path==="server-only"?"":`
        import {AsyncLocalStorage} from "node:async_hooks";
        const stores=new AsyncLocalStorage();
        export const runWithCookies=(store,fn)=>stores.run(store,fn);
        export async function cookies(){
          const store=stores.getStore();if(!store)throw new Error("No CI request context");
          return {
            get:name=>store.has(name)?{name,value:store.get(name)}:undefined,
            getAll:()=>Array.from(store,([name,value])=>({name,value})),
            set:(name,value,options)=>{if(options?.maxAge===0)store.delete(name);else store.set(name,value);}
          };
        }
        export async function headers(){return new Headers({host:"localhost:3000"});}
      `}));
    }}]
  });
  const bundled={exports:{}};
  new Function("require","module","exports",result.outputFiles[0].text)(createRequire(import.meta.url),bundled,bundled.exports);
  assert.equal(typeof bundled.exports.enrollShopeeAffiliateForSession,"function");
  return bundled.exports;
}
if(process.argv.length===3 && process.argv[2]==="--compile-only"){
  await compile();
  console.log("Shopee CI harness bundled successfully; no network or database accessed.");
} else {
  assert.equal(process.argv.length,2,"unexpected arguments");
  await run();
}

async function run(){
  assert.equal(process.env.GITHUB_ACTIONS,"true");
  assert.equal(process.env.LUMINAR_DISPOSABLE_DB,"yes");
  assert.ok(!process.env.VERCEL_ENV,"hosted environment prohibited");
  const project="luminar-platform-ci";
  assert.equal(JSON.parse(readFileSync("supabase/config.jsonc","utf8")).project_id,project);
  const status=execFileSync("supabase",["status","-o","env"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
  const value=key=>status.split("\n").find(line=>line.startsWith(key+"="))?.split("=").slice(1).join("=").replace(/^"|"$/g,"");
  assert.ok(["http://127.0.0.1:54321","http://localhost:54321"].includes(value("API_URL")),"local API required");
  const base="http://127.0.0.1:54321";
  const secretKey=value("SECRET_KEY"),publicKey=value("PUBLISHABLE_KEY")||value("ANON_KEY");
  assert.ok(secretKey?.startsWith("sb_secret_")&&publicKey,"local API keys required");
  Object.assign(process.env,{
    NEXT_PUBLIC_SUPABASE_URL:base,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publicKey,
    NEXT_PUBLIC_SITE_URL:"http://localhost:3000",SUPABASE_SECRET_KEY:secretKey,
    LEGAL_CONSENT_SIGNING_SECRET:randomUUID()+randomUUID(),LUMINAR_AUTH_ENABLED:"true",LUMINAR_LEGAL_CONSENT_READY:"true",
    LUMINAR_AFFILIATE_FAVORITES_LOCAL_TEST:"true",LUMINAR_AFFILIATE_LINKS_LOCAL_TEST:"true",
    LUMINAR_AFFILIATE_SEARCH_RELEASED:"true",LUMINAR_AFFILIATE_PUBLIC_CATALOG_RELEASED:"false",
    LUMINAR_SHOPEE_OWNER_PILOT:"false",SHOPEE_AFFILIATE_APP_ID:"synthetic-shared-catalog"
  });
  delete process.env.SHOPEE_AFFILIATE_APP_SECRET;
  delete process.env.LUMINAR_SHOPEE_PILOT_APP_FINGERPRINT;
  const fixture=sql=>{
    try{return execFileSync("docker",["exec","-i","supabase_db_"+project,"psql","-XqAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],{input:sql,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();}
    catch{throw new Error("Disposable SQL fixture failed (details withheld)");}
  };
  const uuid=id=>{assert.ok(typeof id==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id));return id;};
  assert.equal(fixture("select to_regclass('luminar_shopee_internal.affiliate_bindings') is null"),"t","proposal must not be a migration");
  fixture("begin;\n"+["shopee_affiliate_enrollment","shopee_link_history","shopee_link_management"].map(name=>readFileSync("supabase/proposals/"+name+".sql","utf8")).join("\n")+"\ncommit;\nnotify pgrst,'reload schema';");
  const app=await compile();
  const nativeFetch=globalThis.fetch;
  const credentials=new Map(),calls=[];
  let unexpectedNetwork=0;
  // Fail closed at network boundary. Never pass Shopee requests to native fetch.
  globalThis.fetch=async(input,init)=>{
    const url=new URL(input instanceof Request?input.url:String(input));
    if(url.origin===base){
      const response=await nativeFetch(input,{...init,redirect:"error",signal:init?.signal??AbortSignal.timeout(15000)});
      // Restricted diagnostic on disposable persistence failures. Never log
      // request bodies, tokens, URLs, returned data or provider messages.
      if(!response.ok && ["/rest/v1/rpc/enroll_verified_shopee_affiliate","/rest/v1/rpc/record_shopee_link_history"].includes(url.pathname)){
        try{
          const error=await response.clone().json();
          const code=typeof error.code==="string"&&/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(error.code)?error.code:"unknown";
          console.warn("Disposable Shopee persistence", {rpc:url.pathname.split("/").at(-1),status:response.status,code});
        }catch{console.warn("Disposable Shopee persistence response unavailable");}
      }
      return response;
    }
    if(url.href!=="https://open-api.affiliate.shopee.com.br/graphql"){
      unexpectedNetwork++;throw new Error("Non-local request blocked");
    }
    const auth=new Headers(init?.headers).get("authorization")??"";
    const match=/^SHA256 Credential=([A-Za-z0-9_-]+), Timestamp=(\d+), Signature=([a-f0-9]{64})$/.exec(auth);
    assert.ok(match && credentials.has(match[1]),"only synthetic individual credentials accepted");
    const cred=credentials.get(match[1]);
    const body=String(init.body);
    assert.ok(match[3]===createHash("sha256").update(cred.appId+match[2]+body+cred.secret).digest("hex"),"signature mismatch");
    const {query}=JSON.parse(body);
    const urls=[...query.matchAll(/originUrl:\s*"(https:\/\/shopee\.com\.br\/product\/\d+\/\d+)"/g)].map(m=>m[1]);
    assert.ok(urls.length>0 && !query.includes("affiliate=other"),"canonical product required");
    calls.push({appId:cred.appId,urls});
    const short=(url)=>"https://s.shopee.com.br/fixture-"+cred.appId+"-"+url.split("/").at(-1);
    if(query.includes("generateBatchShortLink")){
      return Response.json({data:{generateBatchShortLink:{total:urls.length,successCount:urls.length,links:urls.map(originUrl=>({originUrl,shortLink:short(originUrl),success:true}))}}});
    }
    assert.equal(urls.length,1);
    return Response.json({data:{generateShortLink:{shortLink:short(urls[0])}}});
  };
  try{
    const request=async(path,key,body,token)=>{
      const r=await fetch(base+path,{method:"POST",headers:{apikey:key,"content-type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
      return {ok:r.ok,status:r.status,data:await r.json()};
    };
    // Wait for PostgREST to discover the installed, service-only functions.
    let ready=false;
    for(let i=0;i<30;i++){
      const r=await request("/rest/v1/rpc/list_shopee_link_history",secretKey,{p_workspace:randomUUID(),p_actor:randomUUID(),p_session:randomUUID(),p_limit:1,p_before_at:null,p_before_id:null});
      if(!r.ok&&r.data.code==="42501"){ready=true;break;}
      assert.ok(!r.ok&&["PGRST202","PGRST204"].includes(r.data.code),"unexpected schema readiness response");
      await pause(250);
    }
    assert.ok(ready,"PostgREST schema not ready");
    // Exercise the exact RPC argument names via PostgREST. An arbitrary
    // nonexistent actor must reach authorization and be denied, not 404.
    const probe=await request("/rest/v1/rpc/enroll_verified_shopee_affiliate",secretKey,{
      p_workspace_id:randomUUID(),p_actor_id:randomUUID(),p_session_id:randomUUID(),
      p_affiliate_id:"ci-probe",p_app_id:"ci-probe",p_secret:"synthetic-probe-only",p_provider_verified_at:new Date(Date.now()-1000).toISOString()
    });
    assert.ok(!probe.ok&&probe.data.code==="42501","named enrollment RPC must resolve and deny nonexistent actor");
    async function account(label){
      const login={email:"shopee-ci-"+randomUUID()+"@example.com",password:randomUUID()+"Aa1!"};
      const user=await request("/auth/v1/admin/users",secretKey,{...login,email_confirm:true});
      assert.ok(user.ok,"local Auth user creation failed");
      const id=uuid(user.data.id);
      const workspace=uuid(fixture(`begin;set local role authenticated;set local "request.jwt.claim.sub"='${id}';select public.provision_personal_workspace('affiliate','Shopee CI');commit;`));
      const cookies=new Map([["luminar_affiliate_workspace",workspace]]);
      const session=await app.runWithCookies(cookies,async()=>{
        const client=await app.createSupabaseServerClient();
        const result=await client.auth.signInWithPassword(login);
        assert.ok(!result.error&&result.data.session?.access_token,"local password login failed");
        return result.data.session;
      });
      const credential={appId:"ci-"+label+"-"+randomUUID(),secret:"synthetic-"+randomUUID()};
      credentials.set(credential.appId,credential);
      return {id,workspace,cookies,token:session.access_token,credential,affiliateId:"ci-"+label+"-"+randomUUID()};
    }
    const [a,b]=await Promise.all([account("a"),account("b")]);
    assert.notEqual(a.id,b.id);assert.notEqual(a.workspace,b.workspace);
    const runAs=(account,fn)=>app.runWithCookies(account.cookies,fn);
    const resolve=account=>runAs(account,()=>app.resolveShopeeEnrollmentAccess());
    assert.equal(await resolve(a),null,"no consent or entitlement");
    fixture(`
      update public.legal_document_versions set status='published',is_current=true,published_at=now() where document_type in ('terms_of_use','privacy_notice');
      insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
      select u.id,d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
      from auth.users u cross join public.legal_document_versions d where u.id in ('${a.id}','${b.id}') and d.is_current and d.status='published';
      insert into public.workspace_hub_entitlements(workspace_id,hub_key,plan_code,status)
      values ('${a.workspace}','affiliate','affiliate_test','active'),('${b.workspace}','affiliate','affiliate_test','active');
      insert into public.workspace_hub_action_rate_policies(hub_key,action_key,version,max_requests,window_seconds,is_active)
      values ('affiliate','affiliate.shopee.link.enroll',1,1,3600,true),
             ('affiliate','affiliate.shopee.link.generate',1,1,3600,true),
             ('affiliate','affiliate.shopee.link.generate_batch',1,1,3600,true);
    `);
    const [accessA,accessB]=await Promise.all([resolve(a),resolve(b)]);
    assert.ok(accessA?.identity.userId===a.id&&accessA.identity.workspaceId===a.workspace,"A verified identity");
    assert.ok(accessB?.identity.userId===b.id&&accessB.identity.workspaceId===b.workspace,"B verified identity");
    assert.notEqual(uuid(accessA.identity.sessionId),uuid(accessB.identity.sessionId));
    const forgedSelector={...b,cookies:new Map(b.cookies)};
    forgedSelector.cookies.set("luminar_affiliate_workspace",a.workspace);
    assert.equal(await resolve(forgedSelector),null,"foreign workspace cookie cannot authorize B");
    // Proof fixture is lexical to CI. No production verifier or browser action.
    const verify=account=>async(identity,cred)=>{
      assert.ok(identity.userId===account.id&&identity.workspaceId===account.workspace&&cred.appId===account.credential.appId,"fixture identity mismatch");
      return {...identity,affiliateId:account.affiliateId,appFingerprint:createHash("sha256").update(cred.appId).digest("hex"),verifiedAt:new Date(Date.now()-1000).toISOString(),capability:"affiliate.shopee.link.generate"};
    };
    assert.deepEqual(await runAs(a,()=>app.enrollShopeeAffiliateForSession(a.credential)),{status:"blocked",reason:"unavailable"});
    const enrolled=await Promise.all([a,b].map(account=>runAs(account,()=>app.enrollShopeeAffiliateForSession(account.credential,verify(account)))));
    assert.deepEqual(enrolled,[{status:"enrolled"},{status:"enrolled"}]);
    const product={shopId:"777",itemId:"501"};
    const card={mode:"single",products:[product]};
    const [first,second]=await Promise.all([
      runAs(a,()=>app.generateGarimpoAffiliateLinks(card)),
      runAs(b,()=>app.generateManualShopeeAffiliateLink({marketplace:"shopee",url:"https://shopee.com.br/product/777/501?affiliate=other"}))
    ]);
    assert.ok(first.status==="success"&&first.history==="saved"&&first.items[0].url.includes(a.credential.appId),"A personal link/history");
    assert.ok(second.status==="success"&&second.history==="saved"&&second.items[0].url.includes(b.credential.appId),"B personal link/history");
    assert.equal((await runAs(a,()=>app.generateGarimpoAffiliateLinks(card))).status,"error","A single quota exhausted");
    assert.equal((await runAs(b,()=>app.generateLegacyPersonalShopeeLink({workspaceId:a.workspace,...product}))).status,"error","foreign selector");
    const batch=await runAs(a,()=>app.generateGarimpoAffiliateLinks({mode:"batch",products:[{shopId:"777",itemId:"502"},{shopId:"777",itemId:"503"}]}));
    assert.ok(batch.status==="success"&&batch.successCount===2&&batch.history==="saved","independent batch quota and history");
    const [historyA,historyB]=await Promise.all([runAs(a,()=>app.listShopeeLinkHistoryForSession()),runAs(b,()=>app.listShopeeLinkHistoryForSession())]);
    assert.ok(historyA.status==="success"&&historyA.items.length===3&&historyA.items.every(row=>row.url.includes(a.credential.appId)),"A isolated history");
    assert.ok(historyB.status==="success"&&historyB.items.length===1&&historyB.items.every(row=>row.url.includes(b.credential.appId)),"B isolated history");
    const row=historyA.items[0].id;
    assert.equal((await runAs(b,()=>app.manageShopeeLinkForSession({action:"delete",id:row}))).status,"not_found");
    assert.equal((await runAs(b,()=>app.generateGarimpoAffiliateLinks(card))).status,"error","B single quota independently exhausted");
    assert.deepEqual(await runAs(a,()=>app.manageShopeeLinkForSession({action:"update",id:row,label:"CI only",favorite:true})),{status:"success",action:"update"});
    const filtered=await runAs(a,()=>app.listManagedShopeeLinksForSession({filters:{favoritesOnly:true}}));
    assert.ok(filtered.status==="success"&&filtered.items.length===1&&filtered.items[0].id===row);
    const denied=await request("/rest/v1/rpc/list_shopee_link_history",publicKey,{p_workspace:a.workspace,p_actor:a.id,p_session:accessA.identity.sessionId,p_limit:1,p_before_at:null,p_before_id:null},b.token);
    assert.ok(!denied.ok&&["42501","PGRST202"].includes(denied.data.code),"browser must not execute service-only history");
    const connection=uuid(fixture(`select connection_id from luminar_shopee_internal.affiliate_bindings where workspace_id='${a.workspace}'`));
    const vaultDenied=await request("/rest/v1/rpc/get_marketplace_credential",publicKey,{p_workspace_id:a.workspace,p_connection_id:connection},b.token);
    assert.ok(!vaultDenied.ok&&["42501","PGRST202"].includes(vaultDenied.data.code),"browser must not read Vault");
    assert.equal(fixture(`select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('${a.workspace}','${b.workspace}')`),"0","links never create credit accounts");
    fixture(`update public.workspace_hub_entitlements set status='suspended' where workspace_id='${a.workspace}' and hub_key='affiliate';`);
    assert.equal((await resolve(a)),null);
    assert.equal((await runAs(a,()=>app.listShopeeLinkHistoryForSession())).status,"error");
    assert.equal((await runAs(a,()=>app.generateGarimpoAffiliateLinks(card))).status,"error");
    assert.equal(calls.length,3,"exactly three synthetic provider mutations");
    assert.equal(unexpectedNetwork,0);
    console.log("Shopee disposable Auth+Vault: two confirmed sessions, individual enrollment, signature verification, independent single/batch quotas, isolated history and management, browser denials, suspension; zero real Shopee calls.");
  }finally{globalThis.fetch=nativeFetch;}
}
