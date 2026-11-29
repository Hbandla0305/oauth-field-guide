// Fails if package.json's version and the newest entry in src/lib/releases.ts differ, or if the
// release list itself is malformed. Run with `npm run check-version`. See docs/RELEASING.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CURRENT_VERSION, RELEASES, compareVersions, groupReleases, parseVersion } from "../src/lib/releases";

const problems: string[] = [];
const pkg = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")) as { version: string };

if (pkg.version !== CURRENT_VERSION) {
  problems.push(`package.json is ${pkg.version} but the newest release in src/lib/releases.ts is ${CURRENT_VERSION}.`);
}

const seen = new Set<string>();
RELEASES.forEach((r, i) => {
  try {
    parseVersion(r.version);
  } catch (e) {
    problems.push((e as Error).message);
    return;
  }
  if (seen.has(r.version)) problems.push(`${r.version} is listed twice.`);
  seen.add(r.version);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || Number.isNaN(Date.parse(r.date))) problems.push(`${r.version} has a bad date: "${r.date}".`);
  if (r.changes.length === 0) problems.push(`${r.version} has no changes.`);
  const prev = RELEASES[i - 1];
  if (prev && compareVersions(prev.version, r.version) <= 0) problems.push(`Releases must be newest first: ${prev.version} comes before ${r.version}.`);
  if (prev && prev.date < r.date) problems.push(`${prev.version} is dated before ${r.version}.`);
  const copy = [r.title, r.summary, ...r.changes.map((c) => c.text)];
  for (const text of copy) if (/[–—]/.test(text)) problems.push(`${r.version}: no em or en dashes in "${text}".`);
});

try {
  groupReleases();
} catch (e) {
  problems.push((e as Error).message);
}

if (problems.length) {
  console.error("check-version failed:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`check-version: ${CURRENT_VERSION} matches package.json (${RELEASES.length} releases).`);
