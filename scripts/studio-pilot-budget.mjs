// Offline review of a finite batch of exact, one-shot submission intentions.
// Never reads credentials, authenticates quotes, grants permission, or calls
// a database/provider. All amounts are integer micro-USD (1 USD = 1,000,000).
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const providers = ["grok-imagine-video-1.5-lite", "fal-minimax-h3-max", "fal-flux-schnell"];
const profiles = {
  "grok-imagine-video-1.5-lite": "video-8s-9x16-480p-silent",
  "fal-minimax-h3-max": "video-8s-9x16-480p-silent",
  "fal-flux-schnell": "image-576x1024-jpeg-4steps",
};
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.string().uuid().transform(v => v.toLowerCase());
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const positiveMoney = money.refine(v => v > 0);
const count = z.number().int().min(1).max(500);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/).refine(v => {
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString() === v.replace("Z", ".000Z");
});
const quote = z.object({
  provider: z.enum(providers),
  profile: z.enum(["video-8s-9x16-480p-silent", "image-576x1024-jpeg-4steps"]),
  maximumMicrosPerAttempt: positiveMoney,
  maxAttempts: count,
  reviewedAt: date,
  validUntil: date,
  evidenceSha256: digest,
}).strict();
const job = z.object({ accountId: uuid, jobKey: digest, provider: z.enum(providers), requestSha256: digest }).strict();
const planSchema = z.object({
  version: z.literal(1),
  mode: z.literal("budget_review_only"),
  currency: z.literal("USD"),
  reviewId: uuid,
  projectRef: z.string().regex(/^[a-z0-9]{20}$/),
  expiresAt: date,
  budgetMicros: positiveMoney,
  priorExposureMicros: money,
  otherCostsMicros: money,
  maxAttemptsPerAccount: count,
  maxMicrosPerAccount: positiveMoney,
  quotes: z.array(quote).min(1).max(3),
  jobs: z.array(job).min(1).max(500),
}).strict();

function canonicalPlan(p) {
  const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
  return {...p, quotes: [...p.quotes].sort((a,b)=>compare(a.provider,b.provider)),
    jobs: [...p.jobs].sort((a,b)=>compare(a.jobKey,b.jobKey))};
}

// Private operator/CI bridge; never exposed via the redacted CLI.
export function canonicalStudioPilotBudget(input, now = Date.now()) {
  if (!reviewStudioPilotBudget(input, now).planValidated) throw new Error("invalid_budget_plan");
  return JSON.stringify(canonicalPlan(planSchema.parse(input)));
}

function blank(blockers) {
  return {
    planValidated: false, withinBudget: false, planSha256: null,
    plannedAttempts: null, accountCount: null, providerAttempts: null,
    currency: "USD", requiredMicros: null, remainingMicros: null,
    quoteEvidenceVerified: false, approvalVerified: false,
    budgetEnforcedAtRuntime: false, readyForPaidPilot: false,
    networkRequests: 0, blockers,
  };
}

export function reviewStudioPilotBudget(input, now = Date.now()) {
  // Reject fractional or unsafe integers before using BigInt. No default
  // price, FX assumption, retry, fallback, or free provider is implied.
  const parsed = planSchema.safeParse(input);
  if (!parsed.success || !Number.isFinite(now)) return blank(["invalid_budget_plan"]);
  const p = parsed.data;
  const blockers = new Set();
  const quotes = new Map();
  const expiry = Date.parse(p.expiresAt);
  if (expiry <= now) blockers.add("plan_expired");
  if (p.projectRef === "iyckoxyjjnsuaykcjzee") blockers.add("protected_project_forbidden");
  for (const q of p.quotes) {
    if (quotes.has(q.provider)) blockers.add("duplicate_provider_quote");
    quotes.set(q.provider, q);
    if (q.profile !== profiles[q.provider]) blockers.add("provider_profile_mismatch");
    const reviewed = Date.parse(q.reviewedAt), until = Date.parse(q.validUntil);
    if (reviewed > now || until <= now || until <= reviewed || until < expiry) blockers.add("quote_outside_validity");
  }
  const seen = new Set(), accounts = new Map(), attempts = new Map();
  let planned = 0n;
  for (const j of p.jobs) {
    if (seen.has(j.jobKey)) blockers.add("duplicate_job");
    seen.add(j.jobKey);
    const q = quotes.get(j.provider);
    if (!q) { blockers.add("missing_provider_quote"); continue; }
    const cost = BigInt(q.maximumMicrosPerAttempt);
    planned += cost;
    attempts.set(j.provider, (attempts.get(j.provider) ?? 0) + 1);
    const a = accounts.get(j.accountId) ?? { attempts: 0, cost: 0n };
    a.attempts++;
    a.cost += cost;
    accounts.set(j.accountId, a);
  }
  for (const [provider, q] of quotes) {
    const n = attempts.get(provider) ?? 0;
    if (!n) blockers.add("unused_provider_quote");
    if (n > q.maxAttempts) blockers.add("provider_attempt_limit_exceeded");
  }
  for (const a of accounts.values()) {
    if (a.attempts > p.maxAttemptsPerAccount) blockers.add("account_attempt_limit_exceeded");
    if (a.cost > BigInt(p.maxMicrosPerAccount)) blockers.add("account_cost_limit_exceeded");
  }
  // Hold the maximum cost of every proposed attempt whether it succeeds,
  // fails, times out, or loses acknowledgement. Prior exposure is a separate
  // operator-supplied conservative hold, not a verified provider balance.
  const total = planned + BigInt(p.priorExposureMicros) + BigInt(p.otherCostsMicros);
  const remaining = BigInt(p.budgetMicros) - total;
  if (remaining < 0n) blockers.add("budget_exceeded");
  // Never output a fingerprint for a structurally unsafe or expired plan.
  // Canonical ordering permits review of the same manifest in another order.
  if (blockers.size) return blank([...blockers]);
  const canonical = canonicalPlan(p);
  return {
    ...blank([]), planValidated: true, withinBudget: true,
    planSha256: createHash("sha256").update(JSON.stringify(canonical)).digest("hex"),
    plannedAttempts: p.jobs.length, accountCount: accounts.size,
    providerAttempts: Object.fromEntries(providers.filter(x=>attempts.has(x)).map(x=>[x,attempts.get(x)])),
    // Decimal strings avoid JSON precision loss and human rounding ambiguity.
    requiredMicros: total.toString(), remainingMicros: remaining.toString(),
  };
}

const MAX_INPUT_BYTES = 256 * 1024;
async function cli() {
  if (process.argv.length !== 2 || process.stdin.isTTY) return blank(["stdin_plan_required"]);
  let size = 0;
  const chunks = [];
  try {
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > MAX_INPUT_BYTES) return blank(["plan_too_large"]);
      chunks.push(chunk);
    }
    // Invalid UTF-8 is not silently replaced. No payload or Zod details
    // are ever printed, including malformed input containing secret data.
    const raw = new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
    return reviewStudioPilotBudget(JSON.parse(raw));
  } catch { return blank(["invalid_budget_plan"]); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await cli();
  console.log(JSON.stringify(report,null,2));
  process.exitCode = report.planValidated ? 0 : 1;
}
