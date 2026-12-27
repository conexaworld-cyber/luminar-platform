// Only run inside the disposable, freshly reset GitHub Actions stack.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.LUMINAR_DISPOSABLE_DB, "yes");
const project = "luminar-platform-ci";
assert.equal(JSON.parse(readFileSync("supabase/config.jsonc", "utf8")).project_id, project);
const env = execFileSync("supabase", ["status", "-o", "env"], { encoding: "utf8", stdio: ["ignore","pipe","ignore"] });
const value = key => env.split("\n").find(line => line.startsWith(key + "="))?.split("=").slice(1).join("=").replace(/^"|"$/g, "");
const base = value("API_URL");
assert.ok(["http://127.0.0.1:54321","http://localhost:54321"].includes(base), "local API required");
const apikey = value("ANON_KEY") || value("PUBLISHABLE_KEY");
assert.ok(apikey, "local API key missing");
function fixture(sql) {
  return execFileSync("docker", ["exec","-i","supabase_db_" + project,"psql","-XqAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"], {input:sql,encoding:"utf8"}).trim();
}
function uuid(id) {
  assert.match(id, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  return id;
}
async function request(path, token, data, expected) {
  const r = await fetch(base + path, {
    redirect:"error", method:data ? "POST":"GET",
    headers:{apikey, "Content-Type":"application/json", ...(token ? {Authorization:"Bearer " + token}:{})},
    body:data ? JSON.stringify(data):undefined
  });
  const result = await r.json();
  if (expected) {
    assert.ok(!r.ok && expected.includes(result.code), path + " unexpected denial status " + r.status);
    return;
  }
  assert.ok(r.ok, path + " failed with " + r.status);
  return result;
}
async function account() {
  const credentials = {email:"seller-" + randomUUID() + "@example.com", password:randomUUID() + "Aa1!"};
  const adminKey = value("SECRET_KEY");
  assert.ok(adminKey?.startsWith("sb_secret_"));
  const fixtureResponse = await fetch(base+"/auth/v1/admin/users", {
    method:"POST", redirect:"error", headers:{apikey:adminKey,"Content-Type":"application/json"},
    body:JSON.stringify({...credentials,email_confirm:true})
  });
  assert.ok(fixtureResponse.ok,"local fixture creation failed");
  const session = await request("/auth/v1/token?grant_type=password", null, credentials);
  const id = uuid(session.user.id);
  assert.ok(session.access_token && session.user.email_confirmed_at);
  const workspace = uuid(fixture(`
    begin;
    set local role authenticated;
    set local "request.jwt.claim.sub" = '${id}';
    select public.provision_personal_workspace('seller','Seller CI');
    commit;`));
  return {id,workspace,credentials,token:session.access_token};
}
const a = await account();
const b = await account();
assert.notEqual(a.workspace,b.workspace);
const product = {title:"Seller CI", sku:"CI-ONE", itemCondition:"new", status:"draft"};
const create = (user, data, expected, workspace=user.workspace) =>
  request("/rest/v1/rpc/create_seller_product",user.token,{p_workspace_id:workspace,p_product:data},expected);
const denied = ["42501"];
await create(a,product,denied);
fixture(`
  begin;
  update public.legal_document_versions set status='published',is_current=true,published_at=now()
    where document_type in ('terms_of_use','privacy_notice');
  insert into public.user_legal_acceptances(user_id,document_version_id,action_type,locale)
  select u.id,d.id,case when d.document_type='terms_of_use' then 'accepted_terms' else 'acknowledged_privacy' end,'pt-BR'
  from auth.users u cross join public.legal_document_versions d
  where u.id in ('${a.id}','${b.id}') and d.is_current and d.status='published';
  commit;`);
await create(a,product,denied);
fixture(`insert into public.workspace_hub_entitlements(workspace_id,hub_key,plan_code,status)
  values ('${a.workspace}','seller','seller_test','active'),('${b.workspace}','seller','seller_test','active');`);
const id = uuid(await create(a,product));
const read = user => request("/rest/v1/seller_products?select=id,title,status&id=eq." + id,user.token);
const update = (user,changes,expected) => request("/rest/v1/rpc/update_seller_product",user.token,
  {p_workspace_id:user.workspace,p_product_id:id,p_changes:changes},expected);
assert.deepEqual(await read(a),[{id,title:product.title,status:"draft"}]);
assert.deepEqual(await read(b),[]);
await create(a,product,["23505"]);
await create(a,{title:"CI",workspace_id:b.workspace},["22023"]);
await create(a,{title:"CI"},denied,b.workspace);
await update(b,{title:"Denied"},["P0002","42501"]);
assert.equal(await update(a,{title:"Updated"}),id);
assert.equal(await update(a,{status:"archived"}),id);
assert.deepEqual(await read(a),[{id,title:"Updated",status:"archived"}]);
console.log("Seller local Auth + REST passed: two sessions, scoped CRUD, isolation and denied writes.");


// Test-only proposal, after the rollback-only pgTAP run. Only this disposable
// CI stack sees the committed schema; the final stop discards all fixtures.
assert.equal(fixture("select to_regclass('public.affiliate_favorites') is null"),"t");
fixture("begin;\n"+readFileSync("supabase/proposals/affiliate_favorites.sql","utf8")+"\ncommit;\nnotify pgrst, 'reload schema';");
fixture(`
  insert into public.workspace_hub_entitlements(workspace_id,hub_key,plan_code,status)
  values ('${a.workspace}','affiliate','affiliate_test','active'),('${b.workspace}','affiliate','affiliate_test','active');
  insert into public.workspace_members(workspace_id,user_id,role,status)
  values ('${a.workspace}','${b.id}','member','active');`);
const aSecond = await request("/auth/v1/token?grant_type=password", null, a.credentials);
assert.notEqual(aSecond.access_token,a.token,"two independent sessions required");
const secondA={...a,token:aSecond.access_token};
const pathForFavorites = workspace => "/rest/v1/affiliate_favorites?select=shop_id,item_id&workspace_id=eq."+workspace;
const favorites = (user,workspace=user.workspace) => request(pathForFavorites(workspace),user.token);
let ready = false;
for(let i=0;i<30;i++){
  const response=await fetch(base+pathForFavorites(a.workspace), {redirect:"error",headers:{apikey,Authorization:"Bearer "+a.token}});
  if(response.ok){ready=true;break;}
  const body=await response.json();
  assert.ok(["PGRST205","42P01"].includes(body.code),"unexpected proposal discovery error");
  await pause(250);
}
assert.ok(ready,"local PostgREST schema did not reload");
function favoriteBody(workspace,item,saved=true,shop="777") {
  return {p_workspace_id:workspace,p_shop_id:shop,p_item_id:String(item),p_saved:saved};
}
const setFavorite=(user,item,saved=true,workspace=user.workspace,expected,shop="777") =>
  request("/rest/v1/rpc/set_shopee_affiliate_favorite",user.token,favoriteBody(workspace,item,saved,shop),expected);
assert.deepEqual(await favorites(a),[]);
await setFavorite(a,501,true,b.workspace,denied);
await request("/rest/v1/rpc/set_shopee_affiliate_favorite",null,favoriteBody(a.workspace,501),["42501","PGRST202"]);
assert.deepEqual(await Promise.all([setFavorite(a,501),setFavorite(secondA,501)]),[true,true]);
assert.deepEqual(await favorites(secondA),[{shop_id:"777",item_id:"501"}]);

// Simultaneous distinct mutations must stop at the actual database limit.
const burst = await Promise.all(Array.from({length:23},async (_,i)=>{
  const token=i%2===0?a.token:secondA.token;
  const r=await fetch(base+"/rest/v1/rpc/set_shopee_affiliate_favorite",{
    method:"POST",redirect:"error",headers:{apikey,Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify(favoriteBody(a.workspace,600+i))
  });
  const body=await r.json();
  if(r.ok){assert.equal(body,true);return true;}
  assert.equal(body.code,"22023","limit must deny cleanly, not race on unique constraints");
  return false;
}));
assert.equal(burst.filter(Boolean).length,19);
const full=await favorites(a);
assert.equal(full.length,20);
assert.equal(new Set(full.map(row=>row.shop_id+":"+row.item_id)).size,20);
assert.deepEqual(await favorites(b,a.workspace),[],"same-workspace second user cannot see first user's favorites");
assert.equal(await setFavorite(b,501,true,a.workspace),true);
assert.equal(await setFavorite(b,501,true,b.workspace),true);
assert.deepEqual(await favorites(b,a.workspace),[{shop_id:"777",item_id:"501"}]);
assert.deepEqual(await favorites(a,b.workspace),[]);
assert.equal(await setFavorite(b,501,false,a.workspace),false);
assert.equal(await setFavorite(b,501,false,b.workspace),false);
assert.equal((await favorites(a)).length,20,"other account removal cannot affect first account");
const removed=full.find(row=>row.item_id!=="501").item_id;
assert.equal(await setFavorite(secondA,removed,false),false);
assert.equal(await setFavorite(a,999),true);
assert.equal((await favorites(secondA)).length,20);
const after=await favorites(a);
await Promise.all(after.filter(row=>row.item_id!=="501").map(row=>setFavorite(a,row.item_id,false)));
assert.deepEqual(await favorites(a),[{shop_id:"777",item_id:"501"}]);
fixture(`delete from public.workspace_members where workspace_id='${a.workspace}' and user_id='${b.id}'`);
assert.equal(fixture(`select
  (select count(*) from public.workspace_hub_credit_accounts where workspace_id in ('${a.workspace}','${b.workspace}'))+
  (select count(*) from public.workspace_hub_credit_reservations where workspace_id in ('${a.workspace}','${b.workspace}'))+
  (select count(*) from public.workspace_hub_credit_ledger where workspace_id in ('${a.workspace}','${b.workspace}'))`),"0");
console.log("Affiliate favorites local Auth + REST passed: two accounts, independent sessions, duplicate race, 23 concurrent writes, limit, isolation, removal, zero credits.");

import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";

const site = "http://localhost:3000";
const secret = value("SECRET_KEY");
assert.ok(secret?.startsWith("sb_secret_"), "missing disposable Supabase secret");
const appEnv = {
  ...process.env, NEXT_PUBLIC_SITE_URL:site, NEXT_PUBLIC_SUPABASE_URL:base,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:apikey, SUPABASE_SECRET_KEY:secret,
  LEGAL_CONSENT_SIGNING_SECRET:randomUUID(), LUMINAR_AUTH_ENABLED:"true",
  LUMINAR_LEGAL_CONSENT_READY:"true", LUMINAR_AFFILIATE_FAVORITES_LOCAL_TEST:"true", NEXT_TELEMETRY_DISABLED:"1"
};
const next = (...args) => spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args],
  {env:appEnv, stdio:"ignore"});
assert.equal((await once(next("build"),"exit"))[0],0,"Local Auth build failed");
const server = next("start","-H","localhost");
let browser;
let step = "startup";
try {
  for (let i=0;i<60;i++) {
    if (server.exitCode !== null) throw Error();
    if (await fetch(site+"/login").then(r=>r.ok).catch(()=>false)) break;
    await pause(500);
  }
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const submit = () => page.locator('form button[type="submit"]:visible').last().click();
  const login = async password => {
    await page.goto(site+"/login");
    await page.getByLabel("E-mail",{exact:true}).fill(a.credentials.email);
    await page.getByLabel("Senha",{exact:true}).fill(password);
    await submit();
    await page.waitForURL(site+"/seller");
  };
  step="registration";
  const signupEmail="registration-"+randomUUID()+"@example.com";
  const password=randomUUID()+"Aa1!";
  await page.goto(site+"/register");
  step="registration inputs";
  await page.locator("#name").fill("Luminar CI");
  await page.locator("#email").fill(signupEmail);
  await page.locator("#password").fill(password);
  await page.locator("#confirmPassword").fill(password);
  step="registration checks";
  await page.locator("#terms-accepted").check();
  await page.locator("#privacy-acknowledged").check();
  await submit();
  step="registration submit";
  await page.waitForURL(/email-confirmation\?requested=1/).catch(async () => {
    const body=await page.locator("body").innerText();
    const known=["documentos legais vigentes","Confira os dados","Tente novamente","Prévia validada","aceitar os Termos","Informe um e-mail"];
    step+=" "+(known.find(x=>body.includes(x)) || "unexpected response");
    throw Error();
  });
  step="signup mailbox";
  const mail = async path => (await fetch("http://127.0.0.1:54324/api/v1/"+path,{redirect:"error"})).json();
  let confirmationLink;
  for(let i=0;i<20&&!confirmationLink;i++){
    const msg=(await mail("messages")).messages.find(m=>m.To.some(t=>t.Address===signupEmail));
    if(msg){
      const html=(await mail("message/"+encodeURIComponent(msg.ID))).HTML;
      confirmationLink=html.match(/href="(http:\/\/localhost:3000\/auth\/email-link\?[^"]+)"/)?.[1].replaceAll("&amp;","&");
    }
    if(!confirmationLink) await pause(500);
  }
  if(!confirmationLink) throw Error();
  step="signup interstitial";
  await page.goto(confirmationLink);
  await page.reload();
  const ledger = () => fixture(`select count(distinct action_type) from public.user_legal_acceptances l join auth.users u on u.id=l.user_id where u.email='${signupEmail}'`);
  assert.equal(ledger(),"0");
  const confirmLink=page.getByRole("link",{name:"Confirmar meu e-mail"});
  await confirmLink.waitFor();
  step="signup PKCE callback";
  await confirmLink.click();
  await page.waitForURL(site+"/onboarding");
  step="signup consent ledger";
  assert.equal(ledger(),"2");
  await context.clearCookies();
  console.log("Registration passed: email, scanner-safe interstitial, PKCE, two legal acknowledgements");
  step="anonymous redirect";
  await page.goto(site+"/seller/products");
  await page.waitForURL(/\/login/);
  step="login";
  await login(a.credentials.password);
  step="catalog";
  await page.goto(site+"/seller/products");
  await page.getByText("Updated",{exact:true}).first().waitFor();
  const button = name => page.getByRole("button",{name,exact:true});
  await button("Novo produto").click();
  const title = page.getByLabel("Nome do produto *");
  const row = name => page.locator("li").filter({hasText:name});
  step="create";
  await title.fill("Browser Seller");
  await page.getByLabel("SKU",{exact:true}).fill("UI-01");
  await button("Cadastrar produto").click();
  await row("Browser Seller").waitFor();
  step="edit";
  await row("Browser Seller").getByText("Editar",{exact:true}).click();
  await title.fill("Browser Updated");
  await button("Salvar alterações").click();
  await row("Browser Updated").waitFor();
  step="archive";
  await row("Browser Updated").getByText("Editar",{exact:true}).click();
  await page.locator('select:has(option[value="archived"])').selectOption("archived");
  await button("Salvar alterações").click();
  const archived = row("Browser Updated").getByText("Arquivado",{exact:true});
  await archived.waitFor();
  await page.reload();
  await archived.waitFor();
  console.log("Seller Chromium passed: anonymous redirect, login, create, edit, archive and reload");
  step="authenticated affiliate favorites";
  await page.goto(site+"/affiliate/shopee/garimpo");
  await page.getByRole("heading",{name:"Favoritos da conta (1/20)"}).waitFor();
  await page.getByText("Produto 501",{exact:true}).waitFor();
  await page.reload();
  await page.getByText("Produto 501",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Remover produto 501 da conta"}).click();
  await page.getByText("Nenhum favorito salvo na conta.",{exact:true}).waitFor();
  await page.reload();
  await page.getByText("Nenhum favorito salvo na conta.",{exact:true}).waitFor();
  assert.deepEqual(await favorites(a),[]);
  console.log("Affiliate Chromium passed: authenticated saved reference, reload, removal and persistence.");
  step="recovery request";
  await context.clearCookies();
  await page.goto(site+"/forgot-password");
  await page.locator("#email").fill(a.credentials.email);
  await submit();
  await page.getByText(/Se existir uma conta/).first().waitFor();
  step="local mailbox";
  const mailbox = async path => (await fetch("http://127.0.0.1:54324/api/v1/"+path,{redirect:"error"})).json();
  let link;
  for(let i=0;i<20&&!link;i++){
    const list=await mailbox("messages");
    const msg=list.messages.find(m=>m.To.some(t=>t.Address===a.credentials.email));
    if(msg){
      const html=(await mailbox("message/"+encodeURIComponent(msg.ID))).HTML;
      link=html.match(/href="(http:\/\/localhost:3000\/auth\/email-link\?[^"]+)"/)?.[1].replaceAll("&amp;","&");
    }
    if(!link) await pause(500);
  }
  if(!link) throw Error();
  step="scanner-safe recovery";
  await page.goto(link);
  const interstitial = await page.reload();
  assert.equal(interstitial.headers()["referrer-policy"],"strict-origin");
  await page.locator('input[name="token_hash"]').waitFor({state:"attached"});
  step="explicit confirmation";
  const confirmation = page.waitForResponse(r=>new URL(r.url()).pathname==="/auth/confirm");
  await submit();
  const response = await confirmation;
  step="confirmation status "+response.status();
  assert.equal(response.status(),303);
  step="recovery destination "+new URL(page.url()).pathname;
  await page.waitForURL(site+"/update-password");
  step="change password";
  const changed=randomUUID()+"Aa1!";
  await page.locator("#new-password").fill(changed);
  await page.locator("#confirm-new-password").fill(changed);
  await submit();
  await page.waitForURL(site+"/login");
  step="reject replay";
  await page.goto(link);
  await submit();
  await page.waitForURL(/forgot-password\?status=expired/);
  step="new login";
  await login(changed);
  console.log("Local recovery passed: mailbox, repeated GET, explicit POST, password change, rejected replay, fresh login");
} catch {
  throw new Error("Local Chromium failed at "+step);
} finally {
  await browser?.close();
  server.kill();
}
