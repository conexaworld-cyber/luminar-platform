// Offline operational preflight. This module never contacts a provider or
// database, reads a dotenv file, starts a worker, or authorizes spending.
import { pathToFileURL } from "node:url";

const PREFIX = "LUMINAR_STUDIO_PILOT_";
const REF = /^[a-z0-9]{20}$/;
// Existing shared/legacy integration URL in the repository's .env.example.
// The operator must additionally inventory ALL protected hosted projects.
const LEGACY_REF = "iyckoxyjjnsuaykcjzee";
const AMBIENT = [
  "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY", "XAI_API_KEY", "GROK_API_KEY", "FAL_KEY",
  "FAL_API_KEY", "FAL_BILLING_KEY",
];
const SECRET_FIELDS = ["SUPABASE_SECRET_KEY", "GROK_KEY", "FAL_KEY", "FAL_BILLING_KEY"];
const looksProvided = (value) =>
  typeof value === "string" && value.length > 0 && !/\s/.test(value) &&
  !/^(fixture|dummy|placeholder|example|changeme|replace|your[-_]|<)/i.test(value);

export function checkStudioPilotEnvironment(env) {
  const blockers = [];
  const read = (name) => env[PREFIX + name];
  const mode = read("MODE");
  if (mode !== "preflight") blockers.push("explicit_preflight_mode_required");
  if (env.VERCEL_ENV === "production" || env.VERCEL_TARGET_ENV === "production")
    blockers.push("production_runtime_forbidden");
  if (AMBIENT.some((name) => Boolean(env[name])))
    blockers.push("ambient_application_configuration_forbidden");

  const ref = read("PROJECT_REF");
  const validRef = typeof ref === "string" && REF.test(ref);
  if (!validRef) blockers.push("invalid_pilot_project_ref");
  const url = read("SUPABASE_URL");
  if (!validRef || (url !== `https://${ref}.supabase.co` &&
      url !== `https://${ref}.supabase.co/`))
    blockers.push("pilot_project_url_mismatch");

  const inventory = read("PROTECTED_PROJECT_REFS");
  const refs = typeof inventory === "string" ? inventory.split(",").map((s) => s.trim()) : [];
  if (refs.length === 0 || refs.some((s) => !REF.test(s)) ||
      new Set(refs).size !== refs.length || !refs.includes(LEGACY_REF) ||
      !refs.some((s) => s !== LEGACY_REF))
    blockers.push("protected_project_inventory_required");
  if (validRef && (ref === LEGACY_REF || refs.includes(ref)))
    blockers.push("protected_project_forbidden");

  for (const field of SECRET_FIELDS) {
    if (!looksProvided(read(field))) blockers.push("missing_or_placeholder_" + field.toLowerCase());
  }
  const suppliedSecrets = SECRET_FIELDS.map(read).filter(looksProvided);
  if (new Set(suppliedSecrets).size !== suppliedSecrets.length)
    blockers.push("reused_credential_value");

  // Never return URLs, ref values, secrets, or a grant/token. Presence is
  // not authentication and operator-supplied inventory is not attestation.
  return {
    configurationComplete: blockers.length === 0,
    credentialsAuthenticated: false,
    isolationVerified: false,
    readyForPaidPilot: false,
    networkRequests: 0,
    blockers,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = checkStudioPilotEnvironment(process.env);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.configurationComplete ? 0 : 1;
}
