// Shared by the /api/agent routes (docs/AGENT_HARNESS.md). Server only. Every response is no-store
// and redacted (runView redacts; error messages are ours).
import { routesFor, type Byok } from "@/lib/ai";
import { accountsLive, getSession } from "@/lib/auth";
import { markRejectedKey } from "@/lib/byok-status";
import { signInPath } from "@/lib/credits";
import { byokFor, KeyLookupError } from "@/lib/key-vault";
import { liveModel } from "@/lib/harness/model";
import { buildRegistry } from "@/lib/harness/registry";
import { ModelUnavailable, RunBusy, RunNotFound, RunRequestError, type RunnerDeps } from "@/lib/harness/runner";
import { pgStore, settleRunCredits, type RunStore } from "@/lib/harness/store";
import { TOOLS } from "@/lib/harness/tools";
import type { Payer } from "@/lib/harness/types";

export const noStore = { "cache-control": "no-store" };

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: noStore });
}

// The signed-in user's id, or the response to send instead. Accounts must be live (rule 7).
export async function agentUser(next = "/agent/runs"): Promise<{ userId: string } | { response: Response }> {
  if (!accountsLive()) return { response: json({ error: "Sign in isn't available yet, so the agent is off." }, 401) };
  const session = await getSession();
  if (!session) return { response: json({ error: "Sign in to use the agent.", signIn: signInPath(next) }, 401) };
  return { userId: session.user.id };
}

// Run, approval and artifact ids are uuids; anything else is simply not found (and never reaches
// the database).
export function validId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

let registry: ReturnType<typeof buildRegistry> | null = null;
export function tools() {
  registry ??= buildRegistry(TOOLS);
  return registry;
}

export function store(): RunStore {
  return pgStore();
}

// The user's keys for this request. Throws KeyLookupError (the route answers 503, nothing charged).
export async function userByok(userId: string): Promise<Byok | null> {
  return byokFor(userId);
}

// Runner dependencies for one request. The model is built lazily: a run waiting for approval never
// needs one. A credits run always uses our routes; a bring-your-own-key run only the user's key,
// with no fallback to ours.
export function runnerDeps(s: RunStore, userId: string, payer: Payer, byok: Byok | null): RunnerDeps {
  return {
    store: s,
    tools: tools(),
    model: () => {
      if (payer === "byok") {
        if (!byok) throw new ModelUnavailable("Your AI provider key is no longer available. Add it again on your account page, then start a new run.");
        const routes = routesFor("quality", byok);
        if (!routes.length) throw new ModelUnavailable("Your AI provider key can't run the agent. Check it on your account page.");
        return liveModel(routes, true);
      }
      const routes = routesFor("quality", null);
      if (!routes.length) throw new ModelUnavailable("No AI provider is available right now. Try again later.");
      return liveModel(routes, false);
    },
    settle: (run, charge) => settleRunCredits(run.userId, run.id, charge),
    onByokError: (err) => markRejectedKey(userId, err),
  };
}

// Maps runner errors to responses. Anything else is a 503 with a generic message.
export function errorResponse(e: unknown, label: string): Response {
  if (e instanceof RunNotFound) return json({ error: "Run not found." }, 404);
  if (e instanceof RunBusy) return json({ error: e.message, busy: true }, 409);
  if (e instanceof RunRequestError) return json({ error: e.message, ...(e.details ? { details: e.details } : {}) }, e.status);
  if (e instanceof KeyLookupError) return json({ error: "Couldn't read your saved AI provider key just now. Nothing was charged. Try again in a minute." }, 503);
  console.error(`[agent] ${label} failed`, e instanceof Error ? e.message.slice(0, 300) : "unknown error");
  return json({ error: "The agent is unavailable right now. Try again in a minute." }, 503);
}

// `?after=<seq>`: only events after this sequence number.
export function afterParam(url: string): number | null {
  const raw = new URL(url).searchParams.get("after");
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}
