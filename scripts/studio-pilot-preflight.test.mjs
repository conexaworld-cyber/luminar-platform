import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkStudioPilotEnvironment as check } from "./studio-pilot-preflight.mjs";

const P = "LUMINAR_STUDIO_PILOT_";
const legacy = "iyckoxyjjnsuaykcjzee";
const prod = "a".repeat(20);
const pilot = "b".repeat(20);
const valid = {
  [P+"MODE"]: "preflight",
  [P+"PROJECT_REF"]: pilot,
  [P+"SUPABASE_URL"]: `https://${pilot}.supabase.co`,
  [P+"PROTECTED_PROJECT_REFS"]: `${legacy},${prod}`,
  [P+"SUPABASE_SECRET_KEY"]: "test-db-nonsecret",
  [P+"GROK_KEY"]: "test-grok-nonsecret",
  [P+"FAL_KEY"]: "test-fal-nonsecret",
  [P+"FAL_BILLING_KEY"]: "test-fal-billing-nonsecret",
};
const report = (overrides) => check({...valid, ...overrides});
const blocked = (overrides, code) => {
  const r = report(overrides);
  assert.equal(r.configurationComplete, false);
  assert.ok(r.blockers.includes(code), JSON.stringify(r));
  assert.equal(r.readyForPaidPilot, false);
};
test("no configuration defaults to blocked", () => {
  assert.equal(check({}).configurationComplete, false);
});
test("complete inputs still never authorize a pilot or attest isolation", () => {
  assert.deepEqual(check(valid), {configurationComplete:true,
    credentialsAuthenticated:false, isolationVerified:false, readyForPaidPilot:false,
    networkRequests:0, blockers:[]});
});
test("live mode and production process are rejected", () => {
  blocked({[P+"MODE"]:"live"}, "explicit_preflight_mode_required");
  blocked({VERCEL_ENV:"production"}, "production_runtime_forbidden");
  blocked({VERCEL_TARGET_ENV:"production"}, "production_runtime_forbidden");
});
test("ambient app credentials and URL require a clean worker environment", () => {
  for (const name of ["SUPABASE_SECRET_KEY","SUPABASE_SERVICE_ROLE_KEY","NEXT_PUBLIC_SUPABASE_URL","XAI_API_KEY","FAL_KEY","FAL_BILLING_KEY"])
    blocked({[name]:"unrelated"}, "ambient_application_configuration_forbidden");
});
test("pilot cannot be legacy or an inventoried protected project", () => {
  for (const ref of [legacy, prod])
    blocked({[P+"PROJECT_REF"]:ref,[P+"SUPABASE_URL"]:`https://${ref}.supabase.co`}, "protected_project_forbidden");
});
test("inventory requires legacy and another distinct project; malformed entries fail", () => {
  for (const refs of ["", legacy, prod, `${legacy},${prod},`, `${legacy},${prod},${prod}`])
    blocked({[P+"PROTECTED_PROJECT_REFS"]:refs},"protected_project_inventory_required");
});
test("exact project origin only: no lookalikes, login, path, query, fragments, ports or http", () => {
  for (const url of [
    `http://${pilot}.supabase.co`, `https://${pilot}.supabase.co.evil.example`,
    `https://name:password@${pilot}.supabase.co`, `https://${pilot}.supabase.co/api`,
    `https://${pilot}.supabase.co?secret=1`, `https://${pilot}.supabase.co/#x`,
    `https://${pilot}.supabase.co:443`, `https://${prod}.supabase.co`,
  ]) blocked({[P+"SUPABASE_URL"]:url},"pilot_project_url_mismatch");
  assert.equal(report({[P+"SUPABASE_URL"]:valid[P+"SUPABASE_URL"]+"/"}).configurationComplete,true);
});
test("reject placeholders and reuse without inspecting or authenticating secret material", () => {
  for (const value of ["", "fixture-only", "changeme", "with space", "<secret>"])
    blocked({[P+"GROK_KEY"]:value},"missing_or_placeholder_grok_key");
  blocked({[P+"GROK_KEY"]:valid[P+"FAL_KEY"]},"reused_credential_value");
});
test("fal generation and billing credentials must be separately configured", () => {
  blocked({[P+"FAL_BILLING_KEY"]:""},"missing_or_placeholder_fal_billing_key");
  blocked({[P+"FAL_BILLING_KEY"]:valid[P+"FAL_KEY"]},"reused_credential_value");
});
test("CLI exit code and fixed redacted report, no network or secret output", () => {
  const entry=fileURLToPath(new URL("./studio-pilot-preflight.mjs",import.meta.url));
  for (const [env, expected] of [[{},1],[valid,0],[{...valid,[P+"MODE"]:"live"},1]]) {
    const r=spawnSync(process.execPath,[entry],{env,encoding:"utf8"});
    assert.equal(r.status,expected);
    assert.equal(r.stderr,"");
    assert.equal(JSON.parse(r.stdout).networkRequests,0);
    for (const sensitive of [pilot,prod,legacy,valid[P+"SUPABASE_SECRET_KEY"],valid[P+"GROK_KEY"],valid[P+"FAL_KEY"],valid[P+"FAL_BILLING_KEY"]])
      assert.ok(!r.stdout.includes(sensitive));
  }
});
