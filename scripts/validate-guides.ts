// Validates every curated guide against the schema and checks that each
// evidence.sourceIds entry points at a real source. Then validates every wait model in
// src/data/wait-models/ (schema, references, cycles, sources, dashes) and warns, without failing,
// when a guide's stored headline range is far from the computed one.
// Usage: npm run validate [file...]   (guide or wait-model files; default: all of both)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { StoredGuide, type Guide } from "../src/lib/guide-schema";
import { estimateWait, headlineRange } from "../src/lib/wait-model";
import { parseWaitModel, rangeDrift } from "../src/lib/wait-model-validate";
import { formatRange } from "../src/lib/format";

const dir = join(__dirname, "../src/data/guides");
const waitDir = join(__dirname, "../src/data/wait-models");
const listJson = (d: string) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).sort().map((f) => join(d, f)) : []);
const args = process.argv.slice(2);
const isWaitFile = (f: string) => f.includes("wait-models");
const files = args.length ? args.filter((f) => !isWaitFile(f)) : listJson(dir);
const waitFiles = args.length ? args.filter(isWaitFile) : listJson(waitDir);

// Headline drift worth a warning: the stored and computed ranges' middles differ by more than this,
// and at least one of them is a day or more (minutes against hours is not worth reconciling).
const DRIFT_WARN = 2;
const DRIFT_MIN_HOURS = 24;

let failed = false;
const guides = new Map<string, Guide>();
for (const file of files) {
  const parsed = StoredGuide.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    failed = true;
    console.error(`✗ ${file}\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
    continue;
  }
  const literal = JSON.stringify(parsed.data).match(/":"(null|undefined|NaN)"/g);
  if (literal) {
    failed = true;
    console.error(`✗ ${file}: literal ${[...new Set(literal)].join(", ")} text where a value should be`);
    continue;
  }
  const ids = new Set(parsed.data.sources.map((s) => s.id));
  const dangling = [...JSON.stringify(parsed.data).matchAll(/"sourceIds":\[([^\]]*)\]/g)]
    .flatMap((m) => (m[1] ? JSON.parse(`[${m[1]}]`) : []))
    .filter((id: string) => !ids.has(id));
  if (dangling.length) {
    failed = true;
    console.error(`✗ ${file}: unknown sourceIds ${[...new Set(dangling)].join(", ")}`);
  } else {
    guides.set(parsed.data.app.slug, parsed.data);
    console.log(`✓ ${file}`);
  }
}

const warnings: string[] = [];
for (const file of waitFiles) {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    failed = true;
    console.error(`✗ ${file}: not valid JSON (${(e as Error).message})`);
    continue;
  }
  const { model, problems } = parseWaitModel(raw);
  if (!model) {
    failed = true;
    console.error(`✗ ${file}\n${problems.map((p) => `  ${p}`).join("\n")}`);
    continue;
  }
  if (basename(file, ".json") !== model.slug) {
    failed = true;
    console.error(`✗ ${file}: slug "${model.slug}" does not match the file name`);
    continue;
  }
  // Every tier must compute (a cycle would throw; validation above should already catch it).
  const byTier = model.tiers.map((t) => ({ tier: t.id, est: estimateWait(model, { tier: t.id }) }));
  console.log(`✓ ${file}`);

  const guide = guides.get(model.slug);
  if (!args.length && !guide) {
    warnings.push(`${model.slug}: no library guide with this slug, so the model is not shown anywhere`);
    continue;
  }
  if (!guide) continue;
  const est = byTier.find((b) => b.tier === model.defaultTier)!.est;
  for (const [name, stored, clock] of [
    ["dev", guide.verdict.timeToDev, est.dev],
    ["any user", guide.verdict.timeToProd, est.prod],
  ] as const) {
    const drift = rangeDrift(stored.hours, { min: clock.typical, max: clock.planFor });
    if (drift > DRIFT_WARN && Math.max(stored.hours.max, clock.planFor) >= DRIFT_MIN_HOURS) {
      warnings.push(`${model.slug} ${name}: stored "${formatRange(stored.range)}" vs computed "${headlineRange(clock)}" (${drift.toFixed(1)}x apart); the page shows the computed one`);
    }
  }
}

if (warnings.length) console.warn(`\n${warnings.length} wait-model warning(s), not failures:\n${warnings.map((w) => `  ! ${w}`).join("\n")}`);
if (waitFiles.length) console.log(`\nWait models checked: ${waitFiles.length}`);
process.exit(failed ? 1 : 0);
