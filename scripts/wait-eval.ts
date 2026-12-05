// Accuracy eval for the wait engine: compares real, dated timelines with what estimateWait()
// predicts. Report only, always exits 0 for now.
//   npm run wait-eval                      src/data/wait-eval.json against src/data/wait-models/
//   npm run wait-eval -- --json            machine-readable
//   npm run wait-eval -- --eval <file> --models <dir>   (e.g. the fixtures in scripts/fixtures)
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
const evalFile = flag("--eval") ?? join(__dirname, "../src/data/wait-eval.json");
const modelDir = flag("--models") ?? join(__dirname, "../src/data/wait-models");

const EvalFile = z.object({
  cases: z.array(
    z.object({
      id: z.string(),
      slug: z.string(),
      tier: z.string().nullish(),
      clock: z.enum(["dev", "prod"]),
      observedHours: z.number().positive(),
      observedOn: z.string(),
      source: z.object({ title: z.string(), url: z.string() }),
      note: z.string().nullable(),
    }),
  ),
});

function done(report: object, text: string[]) {
  console.log(json ? JSON.stringify(report, null, 2) : text.join("\n"));
  process.exit(0);
}

if (!existsSync(evalFile)) done({ cases: [], note: `no eval file at ${evalFile}` }, [`No eval file at ${evalFile}; nothing to evaluate.`]);

const parsed = EvalFile.safeParse(JSON.parse(readFileSync(evalFile, "utf8")));
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  done({ error: "invalid eval file", issues }, [`Invalid eval file ${evalFile}:`, ...issues.map((i) => `  ${i}`)]);
}

const models = new Map<string, WaitModel>();
const skipped: string[] = [];
for (const f of existsSync(modelDir) ? readdirSync(modelDir).filter((x) => x.endsWith(".json")) : []) {
  const { model } = parseWaitModel(JSON.parse(readFileSync(join(modelDir, f), "utf8")));
  if (model) models.set(model.slug, model);
  else skipped.push(f);
}

const rows = [];
const noModel = [];
for (const c of parsed.data!.cases) {
  const model = models.get(c.slug);
  if (!model) {
    noModel.push({ id: c.id, slug: c.slug });
    continue;
  }
  const known = !!c.tier && model.tiers.some((t) => t.id === c.tier);
  const est = estimateWait(model, { tier: c.tier });
  const clock = est[c.clock];
  rows.push({
    id: c.id,
    slug: c.slug,
    tier: est.tier,
    tierFallback: !known,
    clock: c.clock,
    observedHours: c.observedHours,
    typical: clock.typical,
    planFor: clock.planFor,
    // |ln(observed / typical)|: 0 is exact, ln 2 is off by 2x either way.
    logError: Math.abs(Math.log(c.observedHours / Math.max(clock.typical, 0.01))),
    withinPlanFor: c.observedHours <= clock.planFor,
  });
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const med = median(rows.map((r) => r.logError));
const ratio = med === null ? null : Math.exp(med);
const covered = rows.filter((r) => r.withinPlanFor).length;
const summary = {
  cases: parsed.data!.cases.length,
  evaluated: rows.length,
  medianRatio: ratio === null ? null : Math.round(ratio * 100) / 100,
  withinPlanForShare: rows.length ? Math.round((covered / rows.length) * 1000) / 1000 : null,
  noModel,
  invalidModels: skipped,
};

const pad = (s: string, n: number) => s.padEnd(n);
done({ summary, rows }, [
  `Wait eval: ${rows.length} of ${summary.cases} cases have a wait model`,
  "",
  `${pad("case", 28)}${pad("clock", 7)}${pad("observed", 16)}${pad("typical", 16)}${pad("plan for", 16)}within`,
  ...rows.map(
    (r) =>
      `${pad(r.id + (r.tierFallback ? " *" : ""), 28)}${pad(r.clock, 7)}${pad(formatHours(r.observedHours), 16)}${pad(formatHours(r.typical), 16)}${pad(formatHours(r.planFor), 16)}${r.withinPlanFor ? "yes" : "no"}`,
  ),
  ...(rows.some((r) => r.tierFallback) ? ["  * tier missing or unknown, scored on the model's default tier"] : []),
  "",
  ratio === null ? "No cases to score." : `Typical is within ${ratio.toFixed(1)}x of reality on median.`,
  rows.length ? `Reality landed inside plan-for in ${covered} of ${rows.length} cases (${Math.round((covered / rows.length) * 100)}%).` : "",
  noModel.length ? `No wait model yet for: ${[...new Set(noModel.map((n) => n.slug))].join(", ")} (${noModel.length} ${noModel.length === 1 ? "case" : "cases"})` : "Every case has a wait model.",
  skipped.length ? `Invalid models skipped (see npm run validate): ${skipped.join(", ")}` : "",
].filter((l, i, a) => l !== "" || a[i - 1] !== ""));
