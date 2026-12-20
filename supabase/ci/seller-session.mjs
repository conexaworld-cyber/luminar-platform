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
  await request("/auth/v1/signup", null, credentials);
  const session = await request("/auth/v1/token?grant_type=password", null, credentials);
  const id = uuid(session.user.id);
  assert.ok(session.access_token && session.user.email_confirmed_at);
  const workspace = uuid(fixture(`
    begin;
    set local role authenticated;
    set local "request.jwt.claim.sub" = '${id}';
    select public.provision_personal_workspace('seller','Seller CI');
    commit;`));
  return {id,workspace,token:session.access_token};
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
