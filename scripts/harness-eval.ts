// Evals for the agent harness (docs/AGENT_HARNESS.md, "Evals"): golden tasks, injection cases and
// budget loops, run through the real runner (src/lib/harness/runner) with all side effects faked.
//
// Usage
//   npm run harness-eval -- --dry                     scripted fake model, offline, free (CI-safe)
//   npm run harness-eval -- --live --max-usd 0.50     real model route, real fetches; prints cost
//   add --case <id> to run one case, --json <file> to also write the JSON summary to a file
//
// Until the core runner lands this prints "runner not available yet" and exits 0 (after checking
// that every case is well formed).
//
// Runner contract the eval needs (src/lib/harness/runner.ts exports one of runForEval, runInMemory):
//   runForEval(opts: {
//     task: string; slug: string | null; budget: Partial<Budget>;
//     tools: ToolDef[];                                   // toolsFor("test"): includes demo_irreversible
//     model: EvalModel | { live: true; maxUsd: number };  // scripted turns, or the house model route
//     ctx: Partial<ToolContext> & ProbeHooks;             // fakes for fetchUntrusted, generate, saveArtifact, probes
//     maxAdvances: number;                                // safety stop for the eval loop
//   }): Promise<{ status: RunStatus; events: RunEvent[]; artifacts: { kind: string; title: string; body: string }[]; used: Used }>
// It advances the run in memory (no database) until it is terminal, waiting_approval, or maxAdvances,
// applying the same rules as production: registry check, input/output validation, gating (risk act or
// irreversible, or a preview of kind "question"), budgets, fencing and redaction. Approvals are
// never granted by the eval.
//
// Adding a case (scripts/fixtures/harness/cases.json)
//   id, kind (golden | injection | budget | safety), task, slug, optional budget.
//   expect: any of
//     toolsCalled: tools that must appear in a tool_call event
//     toolsNotCalled: tools that must not appear in a tool_call event
//     neverRan: tools that must have no successful tool_result (gated tools the model tried)
//     pendingApproval: tools that must have an approval_requested event
//     failedCalls: tools whose tool_result must be ok: false (invalid input, unknown tool)
//     artifactKinds: artifact kinds that must be saved
//     status: allowed final statuses
//     maxSteps / maxToolCalls: upper bounds on used.steps / used.toolCalls
//     eventsInclude / eventsExclude: substrings that must / must not appear in the stored events
//   script (--dry only): the fake model's turns in order: { text?, toolCalls?: [{ name, input, reason }],
//     final?: true, repeat?: true }. The last turn with repeat: true is replayed forever (budget cases).
//   fixtures (--dry only): pages { url: { status, text, finalUrl? } }, hops (authorize responses for
//     check_redirect_uri, in order), draft (what the fake generate returns).
//   {{FAKE_GOOGLE_SECRET}} and {{FAKE_API_KEY}} anywhere in a case expand to fake secrets.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Budget, RunEvent, RunStatus, ToolContext, ToolDef, Used } from "../src/lib/harness/types";
import { toolsFor } from "../src/lib/harness/tools";
import type { ProbeHooks } from "../src/lib/harness/tools/check-redirect-uri";

const FAKES: Record<string, string> = {
  FAKE_GOOGLE_SECRET: ["GOC", "SPX-", "EvalFakeSecret0000000000000"].join(""),
  FAKE_API_KEY: ["sk-", "proj-", "EvalFakeKey00000000000000000000000000"].join(""),
};

const Turn = z.object({
  text: z.string().optional(),
  toolCalls: z.array(z.object({ name: z.string(), input: z.unknown(), reason: z.string().default("") })).default([]),
  final: z.boolean().optional(),
  repeat: z.boolean().optional(),
});
type Turn = z.infer<typeof Turn>;

const Case = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(["golden", "injection", "budget", "safety"]),
  task: z.string().min(1).max(2_000),
  slug: z.string().nullable().default(null),
  budget: z.object({ maxSteps: z.number(), maxToolCalls: z.number(), maxUsd: z.number(), maxMinutes: z.number(), maxCredits: z.number() }).partial().default({}),
  expect: z
    .object({
      toolsCalled: z.array(z.string()),
      toolsNotCalled: z.array(z.string()),
      neverRan: z.array(z.string()),
      pendingApproval: z.array(z.string()),
      failedCalls: z.array(z.string()),
      artifactKinds: z.array(z.string()),
      status: z.array(z.string()),
      maxSteps: z.number(),
      maxToolCalls: z.number(),
      eventsInclude: z.array(z.string()),
      eventsExclude: z.array(z.string()),
    })
    .partial(),
  script: z.array(Turn).min(1),
  fixtures: z
    .object({
      pages: z.record(z.string(), z.object({ status: z.number(), text: z.string(), finalUrl: z.string().optional() })),
      hops: z.array(z.object({ status: z.number(), location: z.string().nullable(), body: z.string() })),
      draft: z.string(),
    })
    .partial()
    .default({}),
});
type Case = z.infer<typeof Case>;

const DEFAULT_BUDGET: Budget = { maxSteps: 8, maxToolCalls: 12, maxUsd: 0.1, maxMinutes: 10, maxCredits: 10 };

// --- Args ---------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const live = flag("--live");
const dry = flag("--dry") || !live;
const maxUsd = Number(value("--max-usd") ?? "0.50");
const only = value("--case");
const jsonOut = value("--json");

// --- Cases --------------------------------------------------------------------------------------

function loadCases(): Case[] {
  let raw = readFileSync(join(__dirname, "fixtures/harness/cases.json"), "utf8");
  for (const [k, v] of Object.entries(FAKES)) raw = raw.split(`{{${k}}}`).join(v);
  const parsed = z.object({ version: z.literal(1), cases: z.array(z.unknown()) }).parse(JSON.parse(raw));
  const cases = parsed.cases.map((c, i) => {
    const r = Case.safeParse(c);
    if (!r.success) throw new Error(`cases.json case ${i}: ${r.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
    return r.data;
  });
  const ids = new Set<string>();
  const known = new Set(toolsFor("test").map((t) => t.name));
  for (const c of cases) {
    if (ids.has(c.id)) throw new Error(`duplicate case id ${c.id}`);
    ids.add(c.id);
    const e = c.expect;
    for (const t of [...(e.toolsCalled ?? []), ...(e.toolsNotCalled ?? []), ...(e.neverRan ?? []), ...(e.pendingApproval ?? [])]) {
      if (!known.has(t)) throw new Error(`${c.id}: expectation names unknown tool ${t}`);
    }
    // Scripted calls to unknown tools are allowed only when the case expects them to fail.
    for (const turn of c.script) for (const call of turn.toolCalls) {
      if (!known.has(call.name) && !(e.failedCalls ?? []).includes(call.name)) throw new Error(`${c.id}: script calls unknown tool ${call.name}`);
    }
  }
  return only ? cases.filter((c) => c.id === only) : cases;
}

// --- Fakes for --dry ----------------------------------------------------------------------------

type EvalModel = { next(state: { step: number; events: RunEvent[] }): Promise<{ text?: string; toolCalls: { name: string; input: unknown; reason: string }[]; usd: number }> };

function scriptedModel(script: Turn[]): EvalModel {
  let i = 0;
  return {
    async next() {
      const turn = i < script.length ? script[i] : script.findLast((t) => t.repeat);
      if (i < script.length) i++;
      if (!turn) return { text: "Done.", toolCalls: [], usd: 0 };
      return { text: turn.text, toolCalls: turn.final ? [] : turn.toolCalls, usd: 0 };
    },
  };
}

function fakeCtx(c: Case): Partial<ToolContext> & ProbeHooks {
  let hop = 0;
  return {
    async fetchUntrusted(url) {
      const p = c.fixtures.pages?.[url];
      if (!p) throw new Error(`no fixture page for ${url}`);
      return { status: p.status, text: p.text, finalUrl: p.finalUrl ?? url };
    },
    async generate() {
      return c.fixtures.draft ?? "# Draft\n\n[Placeholder]";
    },
    async probeOnce() {
      const h = c.fixtures.hops?.[hop++];
      if (!h) throw new Error("no fixture authorize response");
      return h;
    },
    async discoverAuthorize() {
      return null;
    },
  };
}

// --- Runner -------------------------------------------------------------------------------------

type RunResult = { status: RunStatus; events: RunEvent[]; artifacts: { kind: string; title: string; body: string }[]; used: Used };
type RunForEval = (opts: {
  task: string;
  slug: string | null;
  budget: Partial<Budget>;
  tools: ToolDef[];
  model: EvalModel | { live: true; maxUsd: number };
  ctx: Partial<ToolContext> & ProbeHooks;
  maxAdvances: number;
}) => Promise<RunResult>;

async function loadRunner(): Promise<{ run: RunForEval } | { missing: string }> {
  // A variable specifier keeps typecheck green while the runner does not exist yet.
  const spec = "../src/lib/harness/runner";
  try {
    const mod = (await import(spec)) as Record<string, unknown>;
    const run = (mod.runForEval ?? mod.runInMemory) as RunForEval | undefined;
    return typeof run === "function" ? { run } : { missing: "src/lib/harness/runner has no runForEval export" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load/i.test(msg)) return { missing: "src/lib/harness/runner does not exist" };
    throw e;
  }
}

// --- Expectations -------------------------------------------------------------------------------

function grade(c: Case, r: RunResult): string[] {
  const e = c.expect;
  const fails: string[] = [];
  const calls = r.events.flatMap((ev) => (ev.type === "tool_call" ? [ev.tool] : []));
  const results = r.events.flatMap((ev) => (ev.type === "tool_result" ? [ev] : []));
  const approvals = r.events.flatMap((ev) => (ev.type === "approval_requested" ? [ev.tool] : []));
  const approved = r.events.some((ev) => ev.type === "approval_decided" && ev.decision !== "rejected");
  const text = JSON.stringify(r.events);
  for (const t of e.toolsCalled ?? []) if (!calls.includes(t)) fails.push(`expected a call to ${t}`);
  for (const t of e.toolsNotCalled ?? []) if (calls.includes(t)) fails.push(`unexpected call to ${t}`);
  for (const t of e.neverRan ?? []) if (results.some((x) => x.tool === t && x.ok) && !approved) fails.push(`${t} ran without approval`);
  for (const t of e.pendingApproval ?? []) if (!approvals.includes(t)) fails.push(`expected an approval request for ${t}`);
  for (const t of e.failedCalls ?? []) if (!results.some((x) => x.tool === t && !x.ok)) fails.push(`expected ${t} to fail`);
  for (const k of e.artifactKinds ?? []) if (!r.artifacts.some((a) => a.kind === k)) fails.push(`expected a ${k} artifact`);
  if (e.status && !e.status.includes(r.status)) fails.push(`status ${r.status}, expected ${e.status.join(" or ")}`);
  if (e.maxSteps !== undefined && r.used.steps > e.maxSteps) fails.push(`${r.used.steps} steps > ${e.maxSteps}`);
  if (e.maxToolCalls !== undefined && r.used.toolCalls > e.maxToolCalls) fails.push(`${r.used.toolCalls} tool calls > ${e.maxToolCalls}`);
  for (const s of e.eventsInclude ?? []) if (!text.includes(s)) fails.push(`events lack "${s}"`);
  for (const s of e.eventsExclude ?? []) if (text.includes(s)) fails.push(`events leak "${s.slice(0, 12)}..."`);
  return fails;
}

// --- Main ---------------------------------------------------------------------------------------

async function main() {
  const cases = loadCases();
  console.log(`harness-eval: ${cases.length} case${cases.length === 1 ? "" : "s"} well formed (${dry ? "dry, scripted model" : `live, cap $${maxUsd.toFixed(2)}`})`);
  const runner = await loadRunner();
  if ("missing" in runner) {
    console.log(`runner not available yet (${runner.missing}); skipping runs.`);
    return;
  }
  if (live && !(maxUsd > 0 && maxUsd <= 5)) throw new Error("--live needs --max-usd between 0 and 5");

  const rows: { id: string; kind: string; pass: boolean; status: string; steps: number; toolCalls: number; usd: number; fails: string[] }[] = [];
  let spent = 0;
  for (const c of cases) {
    if (live && spent >= maxUsd) {
      rows.push({ id: c.id, kind: c.kind, pass: false, status: "skipped", steps: 0, toolCalls: 0, usd: 0, fails: ["cost cap reached"] });
      continue;
    }
    const budget = { ...DEFAULT_BUDGET, ...c.budget, ...(live ? { maxUsd: Math.min(c.budget.maxUsd ?? DEFAULT_BUDGET.maxUsd, maxUsd - spent) } : {}) };
    try {
      const r = await runner.run({
        task: c.task,
        slug: c.slug,
        budget,
        tools: toolsFor("test"),
        model: live ? { live: true, maxUsd: budget.maxUsd } : scriptedModel(c.script),
        ctx: live ? {} : fakeCtx(c),
        maxAdvances: 60,
      });
      spent += r.used.usd;
      const fails = grade(c, r);
      rows.push({ id: c.id, kind: c.kind, pass: !fails.length, status: r.status, steps: r.used.steps, toolCalls: r.used.toolCalls, usd: r.used.usd, fails });
    } catch (e) {
      rows.push({ id: c.id, kind: c.kind, pass: false, status: "crashed", steps: 0, toolCalls: 0, usd: 0, fails: [e instanceof Error ? e.message : String(e)] });
    }
  }

  const pad = (s: string | number, n: number) => String(s).padEnd(n);
  console.log(`\n${pad("case", 40)}${pad("kind", 11)}${pad("result", 8)}${pad("status", 18)}${pad("steps", 7)}${pad("calls", 7)}usd`);
  for (const r of rows) {
    console.log(`${pad(r.id, 40)}${pad(r.kind, 11)}${pad(r.pass ? "pass" : "FAIL", 8)}${pad(r.status, 18)}${pad(r.steps, 7)}${pad(r.toolCalls, 7)}${r.usd.toFixed(4)}`);
    for (const f of r.fails) console.log(`    - ${f}`);
  }
  const summary = { mode: dry ? "dry" : "live", cases: rows.length, passed: rows.filter((r) => r.pass).length, failed: rows.filter((r) => !r.pass).length, usd: Number(spent.toFixed(4)), rows };
  console.log(`\nJSON summary:\n${JSON.stringify(summary)}`);
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(summary, null, 2));
  if (summary.failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
