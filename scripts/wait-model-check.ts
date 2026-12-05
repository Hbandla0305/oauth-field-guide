// Offline checks for the wait engine (src/lib/wait-model.ts) against the fixture models in
// scripts/fixtures/wait-models/. No network, no database. Usage: npm run wait-model-check
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { WaitModel } from "../src/lib/guide-schema";
import { estimateWait, headlineRange, isStale, widenFactor } from "../src/lib/wait-model";
import { parseWaitModel } from "../src/lib/wait-model-validate";
import { formatHours } from "../src/lib/format";

const fixtures = join(__dirname, "fixtures/wait-models");
const raw = (name: string) => JSON.parse(readFileSync(join(fixtures, `${name}.json`), "utf8"));
const load = (name: string): WaitModel => {
  const { model, problems } = parseWaitModel(raw(name));
  if (!model) throw new Error(`${name} should be valid: ${problems.join("; ")}`);
  return model;
};

let failures = 0;
let passes = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = typeof expected === "number" && typeof actual === "number" ? Math.abs(actual - expected) < 1e-6 : JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes++;
  else {
    failures++;
    console.error(`✗ ${name}\n    expected ${JSON.stringify(expected)}\n    got      ${JSON.stringify(actual)}`);
  }
}
// Fixture JSON mutated freely to break one rule at a time.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const problemsOf = (mutate: (m: any) => void) => {
  const m = raw("fixture-parallel");
  mutate(m);
  return parseWaitModel(m).problems.join("; ");
};

// Parallel parts take the longest branch, not the sum; prod parts start after every dev part.
const par = load("fixture-parallel");
const basic = estimateWait(par);
check("default tier is used", basic.tier, "basic");
check("parallel: dev typical is the longest branch (1 + 48), not the sum", basic.dev.typical, 49);
check("parallel: dev critical path", basic.dev.path, ["create-app", "verify-domain"]);
check("parallel: off-path branch timing", basic.parts.find((p) => p.id === "write-policy"), { id: "write-policy", clock: "dev", start: 1, finish: 9, inTypical: true, inPlanFor: true, onPath: false });
check("chaining: prod waits for all dev even when its after names an earlier dev part", basic.parts.find((p) => p.id === "review")?.start, 49);
check("chaining: prod typical = dev typical + review", basic.prod.typical, 49 + 168);
check("chaining: prod path starts with the dev path", basic.prod.path, ["create-app", "verify-domain", "review"]);
check("min uses hours.min and skips probabilistic parts", [basic.dev.min, basic.prod.min], [24.5, 96.5]);
check("hands-on sums every counted part, parallel or not", [basic.dev.handsOn.typical, basic.prod.handsOn.typical], [5.25, 5.25]);
check("basis is the weakest label on the any-user path", basic.basis, "sourced");
check("oldest observedOn on the path", basic.oldestObserved, "2025-11");

// Plan-for: typical plus the root sum of squares of each path part's spread (widened max minus
// typical). A change round between 10% and 49% has typical 0 and its whole widened max as spread.
const rss = (...spreads: number[]) => Math.sqrt(spreads.reduce((s, x) => s + x * x, 0));
const round2 = (h: number) => Math.round(h * 100) / 100;
check("plan-for dev: 49 + rss(create 1, domain 48)", basic.dev.planFor, round2(49 + rss(1, 48)));
check("plan-for prod: adds review spread 168 and the 30% change round 168 x1.5 unverified x1.2 stale", basic.prod.planFor, round2(217 + rss(1, 48, 168, 168 * 1.5 * 1.2)));
check("plan-for is far below the sum of worst cases", basic.prod.planFor < 98 + 336 + 168 * 1.8, true);
check("headline range", headlineRange(basic.prod), "9 days to 3 weeks");

// Tier filtering: the security assessment applies only to restricted.
const restricted = estimateWait(par, { tier: "restricted" });
check("tier filtering: restricted adds the assessment", restricted.prod.typical, 49 + 168 + 720);
check("tier filtering: restricted path", restricted.prod.path, ["create-app", "verify-domain", "review", "security"]);
check("tier filtering: inferred third-party widens x1.25", restricted.prod.planFor, round2(937 + rss(1, 48, 168, 1440 * 1.25 - 720)));
check("tier filtering: basis drops to inferred", restricted.basis, "inferred");
check("tier filtering: hands-on includes the assessment", restricted.prod.handsOn.typical, 15.25);
check("tier filtering: basic lists no assessment", basic.parts.some((p) => p.id === "security"), false);
check("unknown tier falls back to the default", estimateWait(par, { tier: "nope" }).tier, "basic");

// Probability thresholds: >= 0.5 counts in typical, >= 0.1 in plan-for, never in min.
const prob = estimateWait(load("fixture-probability"));
check("probability: typical counts p >= 0.5 only", prob.prod.typical, 110);
check("probability: plan-for counts p >= 0.1 only", prob.prod.planFor, 1010);
check("probability: min counts none", prob.prod.min, 10);
check(
  "probability: flags per part",
  prob.parts.map((p) => [p.id, p.inTypical, p.inPlanFor]),
  [["setup", true, true], ["half", true, true], ["just-under-half", false, true], ["one-in-ten", false, true], ["rare", false, false]],
);

// No prod parts for a tier: any user can connect as soon as it works for you. Empty scopes and
// sources nobody cites are fine.
const noProdModel = load("fixture-no-prod");
const selfServe = estimateWait(noProdModel);
check("no prod parts: prod clock equals the dev clock", [selfServe.prod.typical, selfServe.prod.planFor, selfServe.prod.min], [selfServe.dev.typical, selfServe.dev.planFor, selfServe.dev.min]);
check("no prod parts: values", [selfServe.dev.typical, selfServe.dev.planFor], [0.5, 1]);
check("no prod parts: prod path is the dev path", selfServe.prod.path, ["create-app"]);
check("no prod parts: basis still comes from the path", selfServe.basis, "sourced");
check("no prod parts: no prod timings listed", selfServe.parts.some((p) => p.clock === "prod"), false);
check("no prod parts: the partner tier still adds its review", estimateWait(noProdModel, { tier: "partner" }).prod.typical, 336.5);
check("empty scopes and an uncited source are valid", parseWaitModel(raw("fixture-no-prod")).problems, []);

// v1.1: skipped parts keep their place in the chain; recurring parts stay out of both clocks;
// adoption, per-customer and distribution tiers compute like any other part or tier.
const v11 = load("fixture-v11");
const unlisted = estimateWait(v11);
check("skipped part: the next part starts when the skipped part's own after finishes", unlisted.parts.find((p) => p.id === "admin-consent")?.start, 1 + 48);
check("skipped part: typical chain is create, review, consent", unlisted.prod.typical, 1 + 48 + 24);
check("skipped part: typical path leaves it out", unlisted.prod.path, ["create-app", "review", "admin-consent"]);
check("skipped part: counted in plan-for at p >= 0.1", unlisted.prod.planFor, round2(73 + rss(1, 48, 200, 0)));
check("skipped part: left out of min, chain intact", unlisted.prod.min, 0.5 + 24 + 12);
const yearly = unlisted.parts.find((p) => p.id === "yearly-check");
check("recurring: in neither clock", [yearly?.inTypical, yearly?.inPlanFor, yearly?.onPath], [false, false, false]);
check("recurring: no hands-on counted", unlisted.prod.handsOn.typical, 1);
check("per-customer: counted once", unlisted.prod.path.filter((id) => id === "admin-consent").length, 1);
const listed = estimateWait(v11, { tier: "listed" });
check("adoption: counted like any part on the listed tier", listed.prod.typical, 1 + 48 + 720);
check("adoption: on the path", listed.prod.path, ["create-app", "review", "installs"]);
check("distribution tiers and optional v1.1 fields are valid", parseWaitModel(raw("fixture-v11")).problems, []);

// Evidence and age widening, per part.
const review = par.parts.find((p) => p.id === "review")!;
check("evidence widening: sourced provider part x1", widenFactor(review, par.researchedOn), 1);
check("evidence widening: inferred provider part x1.25", widenFactor({ ...review, evidence: { ...review.evidence, label: "inferred" } }, par.researchedOn), 1.25);
check("evidence widening: unverified provider part x1.5", widenFactor({ ...review, evidence: { ...review.evidence, label: "unverified" } }, par.researchedOn), 1.5);
const policy = par.parts.find((p) => p.id === "write-policy")!;
check("evidence widening: your own inferred part is not widened", widenFactor(policy, par.researchedOn), 1);
check("age widening: 18 months is not stale", isStale("2025-06", "2026-12-05"), false);
check("age widening: 19 months is stale", isStale("2025-05", "2026-12-05"), true);
check("age widening: a bare year counts as mid-year", [isStale("2025", "2026-12-05"), isStale("2025", "2027-01-01")], [false, true]);
check("age widening: stale sourced part x1.2", widenFactor({ ...review, observedOn: "2024-01" }, par.researchedOn), 1.2);
check("age widening: stale unverified part x1.8", widenFactor({ ...review, observedOn: "2024-01", evidence: { ...review.evidence, label: "unverified" } }, par.researchedOn), 1.5 * 1.2);

// Validation and cycle detection.
check("cycle: validation reports it", parseWaitModel(raw("fixture-cycle")).problems, ["cycle: a -> b -> a"]);
let threw = false;
try {
  estimateWait(raw("fixture-cycle") as WaitModel);
} catch {
  threw = true;
}
check("cycle: the engine throws instead of looping", threw, true);
check("valid fixture has no problems", parseWaitModel(raw("fixture-parallel")).problems, []);
const has = (name: string, problems: string, needle: string) => check(name, problems.includes(needle), true);
has("dev part may not wait on a prod part", problemsOf((m) => m.parts[1].after.push("review")), "a dev part can't wait on prod part");
has("unknown after id", problemsOf((m) => m.parts[1].after.push("ghost")), `after "ghost" is not a part`);
has("duplicate part id", problemsOf((m) => (m.parts[2].id = "create-app")), "duplicate part id");
has("unknown tier on a part", problemsOf((m) => (m.parts[5].tiers = ["gold"])), `tier "gold" is not a tier`);
has("defaultTier must exist", problemsOf((m) => (m.defaultTier = "gold")), "defaultTier");
has("unknown sourceId", problemsOf((m) => m.parts[3].evidence.sourceIds.push("s9")), `unknown sourceId "s9"`);
has("sources must be https", problemsOf((m) => (m.sources[0].url = "http://example.com")), "must be https");
has("provider numbers need sources unless inferred", problemsOf((m) => (m.parts[3].evidence.sourceIds = [])), "need evidence sourceIds");
has("unverified needs observedOn", problemsOf((m) => (m.parts[4].observedOn = null)), "need observedOn");
has("no em dashes", problemsOf((m) => (m.parts[0].label = "Create — the client")), "no em or en dashes");
has("min <= typical <= max", problemsOf((m) => (m.parts[0].hours.min = 5)), "min <= typical <= max");
check("inferred provider part needs no source", problemsOf((m) => {
  m.parts[3].evidence = { label: "inferred", sourceIds: [], note: null };
}), "");

// Readings match the existing range style.
check("format: minutes", formatHours(0.5), "30 min");
check("format: one hour", formatHours(1), "1 hour");
check("format: same day", formatHours(12), "Same day");
check("format: days range", formatHours({ min: 72, max: 120 }), "3 to 5 days");
check("format: weeks range", formatHours({ min: 1008, max: 1680 }), "6 to 10 weeks");
check("format: mixed units", formatHours({ min: 0.25, max: 1 }), "15 min to 1 hour");
check("format: hours up to same day", formatHours({ min: 2, max: 20 }), "2 to 20 hours");
check("format: same day to weeks", formatHours({ min: 12, max: 336 }), "Same day to 2 weeks");
check("format: same day to one day reads in hours", formatHours({ min: 12, max: 24 }), "12 to 24 hours");
check("format: months",formatHours(2160), "3 months");
check("format: effort hours", formatHours(3, "effort"), "3 hours");
check("format: effort days", formatHours(48, "effort"), "6 working days");
check("format: no dashes ever", /[–—]/.test([0.1, 3, 30, 300, 3000].map((h) => formatHours({ min: h, max: h * 3 })).join()), false);

// The eval script, run on the fixtures.
const evalOut = JSON.parse(
  execFileSync(process.execPath, [require.resolve("tsx/cli"), join(__dirname, "wait-eval.ts"), "--json", "--eval", join(__dirname, "fixtures/wait-eval.json"), "--models", fixtures], { encoding: "utf8" }),
);
check("eval: median ratio", evalOut.summary.medianRatio, 2);
check("eval: share within plan-for", evalOut.summary.withinPlanForShare, 0.667);
check("eval: cases with no model, scored and pending", evalOut.summary.noModel, [
  { id: "no-model", slug: "fixture-missing", set: "cases" },
  { id: "pending-no-model", slug: "fixture-missing", set: "lowerBounds" },
]);
check("eval: provider statements are reported, not scored", [evalOut.summary.evaluated, evalOut.summary.providerStatements.evaluated], [3, 1]);
check("eval: lower bounds score plan-for >= the wait so far", [evalOut.summary.lowerBounds.evaluated, evalOut.summary.lowerBounds.planForCoversShare], [2, 0.5]);
check("eval: the pending miss is listed", evalOut.lowerBoundRows.map((r: { id: string; withinPlanFor: boolean }) => [r.id, r.withinPlanFor]), [["pending-ok", true], ["pending-miss", false]]);
const withProvider = JSON.parse(
  execFileSync(process.execPath, [require.resolve("tsx/cli"), join(__dirname, "wait-eval.ts"), "--json", "--include-provider", "--eval", join(__dirname, "fixtures/wait-eval.json"), "--models", fixtures], { encoding: "utf8" }),
);
check("eval: --include-provider scores them", [withProvider.summary.evaluated, withProvider.summary.providerStatements], [4, null]);
check("eval: invalid models are skipped, not fatal", evalOut.summary.invalidModels, ["fixture-cycle.json"]);

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
