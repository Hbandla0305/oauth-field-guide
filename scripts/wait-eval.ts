// Accuracy eval for the wait engine: compares real, dated timelines with what estimateWait()
// predicts. Report only, always exits 0 for now.
//   npm run wait-eval                      src/data/wait-eval.json against src/data/wait-models/
//   npm run wait-eval -- --json            machine-readable
//   npm run wait-eval -- --include-provider   also score provider-statement cases
//   npm run wait-eval -- --eval <file> --models <dir>   (e.g. the fixtures in scripts/fixtures)
//
// cases: finished waits, scored on typical (median log error) and plan-for (share inside).
//   Cases with evidence "provider-statement" are reported but not scored by default: the models are
//   built largely from provider docs, so scoring against provider statements would be circular.
// lowerBounds: approvals still pending when reported, so observedHours is a minimum. Scored only on
//   whether plan-for is at least that long (a pending wait already past plan-for is a miss).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { WaitModel } from "../src/lib/guide-schema";
import { estimateWait } from "../src/lib/wait-model";
import { parseWaitModel } from "../src/lib/wait-model-validate";
import { formatHours } from "../src/lib/format";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const json = args.includes("--json");
const includeProvider = args.includes("--include-provider");
const evalFile = flag("--eval") ?? join(__dirname, "../src/data/wait-eval.json");
const modelDir = flag("--models") ?? join(__dirname, "../src/data/wait-models");

const Case = z.object({
  id: z.string(),
  slug: z.string(),
  tier: z.string().nullish(),
  clock: z.enum(["dev", "prod"]),
  observedHours: z.number().positive(),
  observedOn: z.string(),
  // Missing counts as firsthand.
  evidence: z.enum(["firsthand", "practitioner-aggregate", "secondhand", "provider-statement"]).optional(),
  source: z.object({ title: z.string(), url: z.string() }),
  note: z.string().nullable(),
});
type Case = z.infer<typeof Case>;
const EvalFile = z.object({ cases: z.array(Case), lowerBounds: z.array(Case).optional() });

function done(report: object, text: string[]): never {
  console.log(json ? JSON.stringify(report, null, 2) : text.join("\n"));
  process.exit(0);
}

if (!existsSync(evalFile)) done({ cases: [], note: `no eval file at ${evalFile}` }, [`No eval file at ${evalFile}; nothing to evaluate.`]);

const parsed = EvalFile.safeParse(JSON.parse(readFileSync(evalFile, "utf8")));
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  done({ error: "invalid eval file", issues }, [`Invalid eval file ${evalFile}:`, ...issues.map((i) => `  ${i}`)]);
}
const data = parsed.data;

const models = new Map<string, WaitModel>();
const skipped: string[] = [];
for (const f of existsSync(modelDir) ? readdirSync(modelDir).filter((x) => x.endsWith(".json")).sort() : []) {
  const { model } = parseWaitModel(JSON.parse(readFileSync(join(modelDir, f), "utf8")));
  if (model) models.set(model.slug, model);
  else skipped.push(f);
}

const evidenceOf = (c: Case) => c.evidence ?? "firsthand";
const noModel: { id: string; slug: string; set: "cases" | "lowerBounds" }[] = [];

function score(c: Case, set: "cases" | "lowerBounds") {
  const model = models.get(c.slug);
  if (!model) {
    noModel.push({ id: c.id, slug: c.slug, set });
    return null;
  }
  const est = estimateWait(model, { tier: c.tier });
  const clock = est[c.clock];
  return {
    id: c.id,
    slug: c.slug,
    tier: est.tier,
    tierFallback: !(c.tier && model.tiers.some((t) => t.id === c.tier)),
    clock: c.clock,
    evidence: evidenceOf(c),
    observedHours: c.observedHours,
    typical: clock.typical,
    planFor: clock.planFor,
    // |ln(observed / typical)|: 0 is exact, ln 2 is off by 2x either way.
    logError: Math.abs(Math.log(c.observedHours / Math.max(clock.typical, 0.01))),
    withinPlanFor: c.observedHours <= clock.planFor,
  };
}
type Row = NonNullable<ReturnType<typeof score>>;
const isScored = (c: Case) => includeProvider || evidenceOf(c) !== "provider-statement";

const rows = data.cases.filter(isScored).map((c) => score(c, "cases")).filter((r): r is Row => r !== null);
const providerRows = includeProvider ? [] : data.cases.filter((c) => !isScored(c)).map((c) => score(c, "cases")).filter((r): r is Row => r !== null);
const boundRows = (data.lowerBounds ?? []).map((c) => score(c, "lowerBounds")).filter((r): r is Row => r !== null);

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const share = (n: number, of: number) => (of ? Math.round((n / of) * 1000) / 1000 : null);
const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
const med = median(rows.map((r) => r.logError));
const ratio = med === null ? null : Math.exp(med);
const covered = rows.filter((r) => r.withinPlanFor).length;
const boundsOk = boundRows.filter((r) => r.withinPlanFor).length;
const providerMed = median(providerRows.map((r) => r.logError));

const summary = {
  cases: data.cases.length,
  evaluated: rows.length,
  includeProvider,
  medianRatio: ratio === null ? null : Math.round(ratio * 100) / 100,
  withinPlanForShare: share(covered, rows.length),
  providerStatements: includeProvider ? null : { evaluated: providerRows.length, medianRatio: providerMed === null ? null : Math.round(Math.exp(providerMed) * 100) / 100, withinPlanForShare: share(providerRows.filter((r) => r.withinPlanFor).length, providerRows.length) },
  lowerBounds: { cases: data.lowerBounds?.length ?? 0, evaluated: boundRows.length, planForCoversShare: share(boundsOk, boundRows.length) },
  noModel,
  invalidModels: skipped,
};

const pad = (s: string, n: number) => (s.length >= n ? s + " " : s.padEnd(n));
const W = Math.max(28, ...[...rows, ...providerRows, ...boundRows].map((r) => r.id.length + 4));
const table = (list: Row[], last: string, cell: (r: Row) => string) => [
  `${pad("case", W)}${pad("clock", 7)}${pad("observed", 18)}${pad("typical", 18)}${pad("plan for", 18)}${last}`,
  ...list.map((r) => `${pad(r.id + (r.tierFallback ? " *" : ""), W)}${pad(r.clock, 7)}${pad(formatHours(r.observedHours), 18)}${pad(formatHours(r.typical), 18)}${pad(formatHours(r.planFor), 18)}${cell(r)}`),
];
const fallback = [...rows, ...providerRows, ...boundRows].some((r) => r.tierFallback);
const noModelSlugs = [...new Set(noModel.map((n) => n.slug))];

done({ summary, rows, providerRows, lowerBoundRows: boundRows }, [
  `Wait eval: ${rows.length} scored of ${data.cases.length} cases${includeProvider ? " (provider statements included)" : ""}`,
  "",
  ...table(rows, "within", (r) => (r.withinPlanFor ? "yes" : "no")),
  "",
  ratio === null ? "No cases to score." : `Typical is within ${ratio.toFixed(1)}x of reality on median.`,
  rows.length ? `Reality landed inside plan-for in ${covered} of ${rows.length} cases (${pct(covered, rows.length)}).` : "",
  ...(providerRows.length
    ? [
        "",
        `Provider statements, not scored (circular with models built from provider docs; --include-provider to score): ${providerRows.length}`,
        ...table(providerRows, "within", (r) => (r.withinPlanFor ? "yes" : "no")),
        `For reference: typical within ${Math.exp(providerMed!).toFixed(1)}x on median; inside plan-for ${providerRows.filter((r) => r.withinPlanFor).length} of ${providerRows.length}.`,
      ]
    : []),
  ...(data.lowerBounds?.length
    ? [
        "",
        `Still pending when reported (observed is a minimum): ${boundRows.length} of ${data.lowerBounds.length} have a model`,
        ...table(boundRows, "plan for covers", (r) => (r.withinPlanFor ? "yes" : "no, miss")),
        boundRows.length ? `Plan-for is at least the wait so far in ${boundsOk} of ${boundRows.length} (${pct(boundsOk, boundRows.length)}).` : "",
      ]
    : []),
  "",
  ...(fallback ? ["* tier missing or unknown, scored on the model's default tier"] : []),
  noModelSlugs.length ? `No model: ${noModelSlugs.join(", ")} (${noModel.length} ${noModel.length === 1 ? "case" : "cases"}: ${noModel.map((n) => n.id).join(", ")})` : "Every case has a wait model.",
  skipped.length ? `Invalid models skipped (see npm run validate): ${skipped.join(", ")}` : "",
].filter((l, i, a) => l !== "" || a[i - 1] !== ""));
