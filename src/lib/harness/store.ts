import { neon, Pool } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { SQL as CREDIT_SQL } from "../credits";
import { appDatabaseUrl } from "../database-url";
import { normaliseUsage, type Usage } from "./budget";
import { HARNESS } from "./config";
import type { NeutralMessage, ToolResultMessage } from "./model";
import type { ApprovalPreview, Budget, Payer, RunEvent, RunStatus } from "./types";

/*
  Durable state for agent runs (migrations/0008_agent_harness.sql). The runner talks to the
  RunStore interface only, so scripts/harness-core-check.ts (and the --dry evals) run it on the
  in-memory store below with no database.

  Concurrency: advance, approve and cancel run under a per-run lock. In Postgres that is
  pg_try_advisory_xact_lock(hashtext('agent_run:' || id)) taken inside a transaction on one pooled
  WebSocket connection, held for the whole call and released at commit or rollback (or when the
  connection drops, so a killed function can't leave a run locked). The writes themselves go
  through the HTTP driver and commit as they happen, so events are visible to GET while a step is
  still running, and a crash keeps everything recorded up to that point.
*/

// The pending part of a step: the model asked for a gated tool (approval or a question), so the
// tool results for that step wait until the user decides.
export type PendingStep = {
  approvalId: string;
  callId: string;
  tool: string;
  // Results already known for the other calls of the step, in call order; the pending call's slot is null.
  results: (ToolResultMessage | null)[];
};

export type ModelState = { messages: NeutralMessage[]; pending?: PendingStep | null };

export type RunRow = {
  id: string;
  userId: string;
  slug: string | null;
  task: string;
  status: RunStatus;
  budget: Budget;
  used: Usage;
  payer: Payer;
  creditHoldId: string | null;
  modelState: ModelState;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  cancelRequested: boolean;
  settledCredits: number | null;
};

export type ApprovalRow = {
  id: string;
  runId: string;
  tool: string;
  input: unknown;
  preview: ApprovalPreview;
  status: "pending" | "approved" | "rejected";
  decidedInput: unknown;
  createdAt: string;
};

export type ArtifactRow = { id: string; runId: string; kind: string; title: string; body: string; mime: string; createdAt: string };

export type EventRow = { seq: number; at: string; event: RunEvent };

export type NewRun = { id: string; userId: string; slug: string | null; task: string; status: RunStatus; budget: Budget; payer: Payer; creditHoldId: string | null; modelState: ModelState };

export type RunPatch = Partial<{ status: RunStatus; used: Usage; modelState: ModelState; finished: boolean }>;

export type RunSummary = { id: string; status: RunStatus; task: string; slug: string | null; payer: Payer; used: Usage; createdAt: string; finishedAt: string | null };

export interface RunStore {
  // Inserts the run unless the user is over the hourly or active-run limit (then null).
  createRun(run: NewRun): Promise<RunRow | null>;
  countRecentRuns(userId: string): Promise<{ lastHour: number; active: number }>;
  getRun(id: string): Promise<RunRow | null>;
  listRuns(userId: string, limit: number): Promise<RunSummary[]>;
  // Runs fn while holding the run's lock. Waits up to waitMs for it; { locked: false } if it never came free.
  withLock<T>(runId: string, waitMs: number, fn: () => Promise<T>): Promise<{ locked: true; value: T } | { locked: false }>;
  updateRun(id: string, patch: RunPatch): Promise<void>;
  requestCancel(id: string): Promise<void>;
  // Appends events with the next sequence numbers (call under the run's lock).
  appendEvents(runId: string, events: RunEvent[]): Promise<void>;
  lastSeq(runId: string): Promise<number>;
  listEvents(runId: string, afterSeq: number, limit: number): Promise<EventRow[]>;
  createApproval(a: { runId: string; tool: string; input: unknown; preview: ApprovalPreview }): Promise<ApprovalRow>;
  getApproval(runId: string, id: string): Promise<ApprovalRow | null>;
  // Moves a pending approval to approved or rejected. False if it was no longer pending.
  decideApproval(runId: string, id: string, status: "approved" | "rejected", decidedBy: string, decidedInput?: unknown): Promise<boolean>;
  pendingApprovals(runId: string): Promise<ApprovalRow[]>;
  saveArtifact(a: { runId: string; kind: string; title: string; body: string; mime: string }): Promise<ArtifactRow>;
  listArtifacts(runId: string): Promise<Omit<ArtifactRow, "body">[]>;
  getArtifact(runId: string, id: string): Promise<ArtifactRow | null>;
  // Records the credit settlement once (null when it was already recorded).
  markSettled(runId: string, credits: number): Promise<boolean>;
}

// ---- Credits settlement on the ledger (src/lib/credits.ts, migrations/0003) ----

// The ledger has hold, settle (closes a hold at its full price) and refund (gives a hold back), one
// close per hold. A partial settle is built from those, in ONE transaction under the user's ledger
// lock (namespace 7204, the same lock credits.hold takes):
//   1. refund the run's hold (`agent:<runId>`), giving all of it back (a no-op if the daily sweep
//      already refunded it);
//   2. hold what the run used, ref `agent:<runId>:used`, capped at the balance that now exists;
//   3. settle that hold.
// Net effect: the user pays exactly the used credits. Every row is idempotent on its ref (the
// ledger's unique indexes), so a retried settle changes nothing.
export const SETTLE_SQL = {
  finalHold: `with bal as (
  select coalesce(sum(amount), 0)::int as balance from credit_ledger where user_id = $1::text
)
insert into credit_ledger (user_id, kind, amount, reason, ref)
select $1::text, 'hold', -least($2::int, bal.balance), $3::text, $4::text from bal
where least($2::int, bal.balance) > 0
on conflict do nothing
returning amount`,
} as const;

export function holdRef(runId: string): string {
  return `agent:${runId}`;
}

export async function settleRunCredits(userId: string, runId: string, charge: number): Promise<void> {
  const url = appDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = neon(url);
  const ref = holdRef(runId);
  const used = `${ref}:used`;
  await db.transaction([
    db.query(CREDIT_SQL.lockUser, [userId]),
    db.query(CREDIT_SQL.refund, [ref]),
    db.query(SETTLE_SQL.finalHold, [userId, Math.max(0, Math.floor(charge)), "agent run", used]),
    db.query(CREDIT_SQL.settle, [used]),
  ]);
}

// ---- Postgres ----

type Row = Record<string, unknown>;

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));
const isoOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : iso(v));

function toRun(r: Row): RunRow {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    slug: (r.slug as string | null) ?? null,
    task: String(r.task),
    status: r.status as RunStatus,
    budget: r.budget as Budget,
    used: normaliseUsage(r.used),
    payer: r.payer as Payer,
    creditHoldId: (r.credit_hold_id as string | null) ?? null,
    modelState: (r.model_state as ModelState) ?? { messages: [] },
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    finishedAt: isoOrNull(r.finished_at),
    cancelRequested: r.cancel_requested_at !== null && r.cancel_requested_at !== undefined,
    settledCredits: r.settled_credits === null || r.settled_credits === undefined ? null : Number(r.settled_credits),
  };
}

function toApproval(r: Row): ApprovalRow {
  return {
    id: String(r.id),
    runId: String(r.run_id),
    tool: String(r.tool),
    input: r.input,
    preview: r.preview as ApprovalPreview,
    status: r.status as ApprovalRow["status"],
    decidedInput: r.decided_input ?? null,
    createdAt: iso(r.created_at),
  };
}

function toArtifact(r: Row): ArtifactRow {
  return { id: String(r.id), runId: String(r.run_id), kind: String(r.kind), title: String(r.title), body: String(r.body ?? ""), mime: String(r.mime), createdAt: iso(r.created_at) };
}

const RUN_COLUMNS = `id, user_id, slug, task, status, budget, used, payer, credit_hold_id, model_state, created_at, updated_at, finished_at, cancel_requested_at, settled_credits`;

export const STORE_SQL = {
  lockUserRuns: `select pg_advisory_xact_lock(7210, hashtext($1::text))`,
  insertRun: `with n as (
  select
    count(*) filter (where created_at > now() - interval '1 hour')::int as hour_n,
    count(*) filter (where status not in ('done', 'failed', 'cancelled', 'out_of_budget') and created_at > now() - interval '7 days')::int as active_n
  from agent_run where user_id = $2::text and created_at > now() - interval '7 days'
)
insert into agent_run (id, user_id, slug, task, status, budget, used, payer, credit_hold_id, model_state)
select $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::jsonb, $7::jsonb, $8::text, $9::text, $10::jsonb
from n where n.hour_n < $11::int and n.active_n < $12::int
returning ${RUN_COLUMNS}`,
  countRuns: `select
  count(*) filter (where created_at > now() - interval '1 hour')::int as hour_n,
  count(*) filter (where status not in ('done', 'failed', 'cancelled', 'out_of_budget'))::int as active_n
from agent_run where user_id = $1::text and created_at > now() - interval '7 days'`,
  getRun: `select ${RUN_COLUMNS} from agent_run where id = $1::uuid`,
  listRuns: `select id, status, task, slug, payer, used, created_at, finished_at from agent_run where user_id = $1::text order by created_at desc limit $2::int`,
  tryLock: `select pg_try_advisory_xact_lock(hashtext('agent_run:' || $1::text)) as ok`,
  updateRun: `update agent_run set
  status = coalesce($2::text, status),
  used = coalesce($3::jsonb, used),
  model_state = coalesce($4::jsonb, model_state),
  finished_at = case when $5::boolean then coalesce(finished_at, now()) else finished_at end,
  updated_at = now()
where id = $1::uuid`,
  requestCancel: `update agent_run set cancel_requested_at = coalesce(cancel_requested_at, now()), updated_at = now() where id = $1::uuid`,
  markSettled: `update agent_run set settled_credits = $2::int, updated_at = now() where id = $1::uuid and settled_credits is null returning id`,
  appendEvents: `insert into agent_event (run_id, seq, event)
select $1::uuid, coalesce((select max(seq) from agent_event where run_id = $1::uuid), 0) + e.ord, e.event
from jsonb_array_elements($2::jsonb) with ordinality as e(event, ord)`,
  lastSeq: `select coalesce(max(seq), 0)::int as seq from agent_event where run_id = $1::uuid`,
  listEvents: `select seq, at, event from agent_event where run_id = $1::uuid and seq > $2::int order by seq limit $3::int`,
  createApproval: `insert into agent_approval (id, run_id, tool, input, preview, status) values ($1::uuid, $2::uuid, $3::text, $4::jsonb, $5::jsonb, 'pending')
returning id, run_id, tool, input, preview, status, decided_input, created_at`,
  getApproval: `select id, run_id, tool, input, preview, status, decided_input, created_at from agent_approval where id = $1::uuid and run_id = $2::uuid`,
  decideApproval: `update agent_approval set status = $3::text, decided_by = $4::text, decided_at = now(), decided_input = $5::jsonb
where id = $1::uuid and run_id = $2::uuid and status = 'pending' returning id`,
  pendingApprovals: `select id, run_id, tool, input, preview, status, decided_input, created_at from agent_approval where run_id = $1::uuid and status = 'pending' order by created_at`,
  saveArtifact: `insert into agent_artifact (id, run_id, kind, title, body, mime) values ($1::uuid, $2::uuid, $3::text, $4::text, $5::text, $6::text)
returning id, run_id, kind, title, body, mime, created_at`,
  listArtifacts: `select id, run_id, kind, title, '' as body, mime, created_at from agent_artifact where run_id = $1::uuid order by created_at`,
  getArtifact: `select id, run_id, kind, title, body, mime, created_at from agent_artifact where id = $1::uuid and run_id = $2::uuid`,
} as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function pgStore(): RunStore {
  const url = appDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = neon(url);
  const q = (text: string, params: unknown[] = []) => db.query(text, params) as Promise<Row[]>;

  return {
    async createRun(run) {
      const [, rows] = await db.transaction([
        db.query(STORE_SQL.lockUserRuns, [run.userId]),
        db.query(STORE_SQL.insertRun, [
          run.id,
          run.userId,
          run.slug,
          run.task,
          run.status,
          JSON.stringify(run.budget),
          JSON.stringify(normaliseUsage(null)),
          run.payer,
          run.creditHoldId,
          JSON.stringify(run.modelState),
          HARNESS.runsPerHour,
          HARNESS.activeRunsPerUser,
        ]),
      ]);
      return rows[0] ? toRun(rows[0] as Row) : null;
    },
    async countRecentRuns(userId) {
      const [r] = await q(STORE_SQL.countRuns, [userId]);
      return { lastHour: Number(r?.hour_n ?? 0), active: Number(r?.active_n ?? 0) };
    },
    async getRun(id) {
      const [r] = await q(STORE_SQL.getRun, [id]);
      return r ? toRun(r) : null;
    },
    async listRuns(userId, limit) {
      const rows = await q(STORE_SQL.listRuns, [userId, limit]);
      return rows.map((r) => ({ id: String(r.id), status: r.status as RunStatus, task: String(r.task), slug: (r.slug as string | null) ?? null, payer: r.payer as Payer, used: normaliseUsage(r.used), createdAt: iso(r.created_at), finishedAt: isoOrNull(r.finished_at) }));
    },
    async withLock(runId, waitMs, fn) {
      // One WebSocket connection holds the transaction (and with it the advisory lock).
      const pool = new Pool({ connectionString: url, max: 1 });
      const client = await pool.connect();
      try {
        const deadline = Date.now() + waitMs;
        await client.query("begin");
        for (;;) {
          const res = await client.query(STORE_SQL.tryLock, [runId]);
          if (res.rows[0]?.ok) break;
          if (Date.now() >= deadline) {
            await client.query("rollback");
            return { locked: false };
          }
          await sleep(250);
        }
        try {
          const value = await fn();
          await client.query("commit");
          return { locked: true, value };
        } catch (e) {
          await client.query("rollback").catch(() => {});
          throw e;
        }
      } finally {
        client.release();
        await pool.end().catch(() => {});
      }
    },
    async updateRun(id, patch) {
      await q(STORE_SQL.updateRun, [
        id,
        patch.status ?? null,
        patch.used ? JSON.stringify(patch.used) : null,
        patch.modelState ? JSON.stringify(patch.modelState) : null,
        Boolean(patch.finished),
      ]);
    },
    async requestCancel(id) {
      await q(STORE_SQL.requestCancel, [id]);
    },
    async appendEvents(runId, events) {
      if (!events.length) return;
      await q(STORE_SQL.appendEvents, [runId, JSON.stringify(events)]);
    },
    async lastSeq(runId) {
      const [r] = await q(STORE_SQL.lastSeq, [runId]);
      return Number(r?.seq ?? 0);
    },
    async listEvents(runId, afterSeq, limit) {
      const rows = await q(STORE_SQL.listEvents, [runId, afterSeq, limit]);
      return rows.map((r) => ({ seq: Number(r.seq), at: iso(r.at), event: r.event as RunEvent }));
    },
    async createApproval(a) {
      const [r] = await q(STORE_SQL.createApproval, [randomUUID(), a.runId, a.tool, JSON.stringify(a.input ?? null), JSON.stringify(a.preview)]);
      return toApproval(r);
    },
    async getApproval(runId, id) {
      const [r] = await q(STORE_SQL.getApproval, [id, runId]);
      return r ? toApproval(r) : null;
    },
    async decideApproval(runId, id, status, decidedBy, decidedInput) {
      const rows = await q(STORE_SQL.decideApproval, [id, runId, status, decidedBy, decidedInput === undefined ? null : JSON.stringify(decidedInput)]);
      return rows.length > 0;
    },
    async pendingApprovals(runId) {
      return (await q(STORE_SQL.pendingApprovals, [runId])).map(toApproval);
    },
    async saveArtifact(a) {
      const [r] = await q(STORE_SQL.saveArtifact, [randomUUID(), a.runId, a.kind, a.title, a.body, a.mime]);
      return toArtifact(r);
    },
    async listArtifacts(runId) {
      return (await q(STORE_SQL.listArtifacts, [runId])).map((r) => {
        const { body: _body, ...rest } = toArtifact(r);
        void _body;
        return rest;
      });
    },
    async getArtifact(runId, id) {
      const [r] = await q(STORE_SQL.getArtifact, [id, runId]);
      return r ? toArtifact(r) : null;
    },
    async markSettled(runId, credits) {
      return (await q(STORE_SQL.markSettled, [runId, credits])).length > 0;
    },
  };
}

// ---- In memory (offline checks, --dry evals) ----

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export function memoryStore(): RunStore & { runs: Map<string, RunRow>; events: Map<string, EventRow[]>; approvals: Map<string, ApprovalRow>; artifacts: Map<string, ArtifactRow> } {
  const runs = new Map<string, RunRow>();
  const events = new Map<string, EventRow[]>();
  const approvals = new Map<string, ApprovalRow>();
  const artifacts = new Map<string, ArtifactRow>();
  const locks = new Set<string>();
  const now = () => new Date().toISOString();
  const store = {
    runs,
    events,
    approvals,
    artifacts,
    async createRun(run: NewRun) {
      const mine = [...runs.values()].filter((r) => r.userId === run.userId);
      const hour = mine.filter((r) => Date.now() - Date.parse(r.createdAt) < 3_600_000).length;
      const active = mine.filter((r) => !["done", "failed", "cancelled", "out_of_budget"].includes(r.status)).length;
      if (hour >= HARNESS.runsPerHour || active >= HARNESS.activeRunsPerUser) return null;
      const row: RunRow = { ...clone(run), used: normaliseUsage(null), createdAt: now(), updatedAt: now(), finishedAt: null, cancelRequested: false, settledCredits: null };
      runs.set(run.id, row);
      return clone(row);
    },
    async countRecentRuns(userId: string) {
      const mine = [...runs.values()].filter((r) => r.userId === userId);
      return { lastHour: mine.length, active: mine.filter((r) => !["done", "failed", "cancelled", "out_of_budget"].includes(r.status)).length };
    },
    async getRun(id: string) {
      const r = runs.get(id);
      return r ? clone(r) : null;
    },
    async listRuns(userId: string, limit: number) {
      return [...runs.values()].filter((r) => r.userId === userId).slice(-limit).reverse().map((r) => ({ id: r.id, status: r.status, task: r.task, slug: r.slug, payer: r.payer, used: { ...r.used }, createdAt: r.createdAt, finishedAt: r.finishedAt }));
    },
    async withLock<T>(runId: string, waitMs: number, fn: () => Promise<T>) {
      const deadline = Date.now() + waitMs;
      while (locks.has(runId)) {
        if (Date.now() >= deadline) return { locked: false as const };
        await sleep(10);
      }
      locks.add(runId);
      try {
        return { locked: true as const, value: await fn() };
      } finally {
        locks.delete(runId);
      }
    },
    async updateRun(id: string, patch: RunPatch) {
      const r = runs.get(id);
      if (!r) return;
      if (patch.status) r.status = patch.status;
      if (patch.used) r.used = clone(patch.used);
      if (patch.modelState) r.modelState = clone(patch.modelState);
      if (patch.finished && !r.finishedAt) r.finishedAt = now();
      r.updatedAt = now();
    },
    async requestCancel(id: string) {
      const r = runs.get(id);
      if (r) r.cancelRequested = true;
    },
    async appendEvents(runId: string, list: RunEvent[]) {
      const arr = events.get(runId) ?? [];
      for (const e of list) arr.push({ seq: arr.length + 1, at: now(), event: clone(e) });
      events.set(runId, arr);
    },
    async lastSeq(runId: string) {
      return events.get(runId)?.length ?? 0;
    },
    async listEvents(runId: string, afterSeq: number, limit: number) {
      return clone((events.get(runId) ?? []).filter((e) => e.seq > afterSeq).slice(0, limit));
    },
    async createApproval(a: { runId: string; tool: string; input: unknown; preview: ApprovalPreview }) {
      const row: ApprovalRow = { id: randomUUID(), runId: a.runId, tool: a.tool, input: clone(a.input), preview: clone(a.preview), status: "pending", decidedInput: null, createdAt: now() };
      approvals.set(row.id, row);
      return clone(row);
    },
    async getApproval(runId: string, id: string) {
      const a = approvals.get(id);
      return a && a.runId === runId ? clone(a) : null;
    },
    async decideApproval(runId: string, id: string, status: "approved" | "rejected", _decidedBy: string, decidedInput?: unknown) {
      const a = approvals.get(id);
      if (!a || a.runId !== runId || a.status !== "pending") return false;
      a.status = status;
      a.decidedInput = decidedInput === undefined ? null : clone(decidedInput);
      return true;
    },
    async pendingApprovals(runId: string) {
      return [...approvals.values()].filter((a) => a.runId === runId && a.status === "pending").map(clone);
    },
    async saveArtifact(a: { runId: string; kind: string; title: string; body: string; mime: string }) {
      const row: ArtifactRow = { id: randomUUID(), ...a, createdAt: now() };
      artifacts.set(row.id, row);
      return clone(row);
    },
    async listArtifacts(runId: string) {
      return [...artifacts.values()].filter((a) => a.runId === runId).map(({ body: _b, ...rest }) => (void _b, rest));
    },
    async getArtifact(runId: string, id: string) {
      const a = artifacts.get(id);
      return a && a.runId === runId ? clone(a) : null;
    },
    async markSettled(runId: string, credits: number) {
      const r = runs.get(runId);
      if (!r || r.settledCredits !== null) return false;
      r.settledCredits = credits;
      return true;
    },
  };
  return store;
}
