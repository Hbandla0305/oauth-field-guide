import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { routesFor } from "@/lib/ai";
import { creditLabel, hold, refund } from "@/lib/credits";
import { findGuide } from "@/lib/guides";
import { usedView } from "@/lib/harness/budget";
import { clampBudget, DEFAULT_BUDGET, HARNESS } from "@/lib/harness/config";
import { taskMessage } from "@/lib/harness/runner";
import { redact, redactDeep } from "@/lib/harness/redact";
import { holdRef } from "@/lib/harness/store";
import type { Payer } from "@/lib/harness/types";
import { KeyLookupError, runnableProviders } from "@/lib/key-vault";
import { crossSiteRefusal } from "@/lib/request-guard";
import { agentUser, errorResponse, json, store, userByok } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  task: z.string().trim().min(1).max(HARNESS.maxTaskChars),
  slug: z
    .string()
    .regex(/^[a-z0-9-]{1,60}$/)
    .nullish(),
  budget: z
    .object({
      maxSteps: z.number().finite(),
      maxToolCalls: z.number().finite(),
      maxUsd: z.number().finite(),
      maxMinutes: z.number().finite(),
      maxCredits: z.number().finite(),
    })
    .partial()
    .strict()
    .optional(),
});

// Start a run: { task, slug?, budget? } -> { id, quoteCredits, payer, budget }. A run paid with
// credits holds budget.maxCredits now and settles to what it used when it finishes. A run on the
// user's own AI provider key costs 0 credits.
export async function POST(req: NextRequest) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const user = await agentUser();
  if ("response" in user) return user.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Describe the task in up to 2000 characters.", details: parsed.error.issues.slice(0, 5).map((i) => i.message) }, 400);
  const { task } = parsed.data;

  let slug: string | null = null;
  if (parsed.data.slug) {
    const guide = await findGuide(parsed.data.slug);
    if (!guide) return json({ error: "That provider guide doesn't exist." }, 400);
    slug = guide.app.slug;
  }

  try {
    const s = store();
    const recent = await s.countRecentRuns(user.userId);
    if (recent.lastHour >= HARNESS.runsPerHour) return json({ error: `You can start ${HARNESS.runsPerHour} runs an hour. Try again later.` }, 429);
    if (recent.active >= HARNESS.activeRunsPerUser) return json({ error: `You have ${recent.active} runs in progress. Finish or cancel one first.` }, 429);

    let byok;
    try {
      byok = await userByok(user.userId);
    } catch (e) {
      if (e instanceof KeyLookupError) return errorResponse(e, "create");
      throw e;
    }
    const payer: Payer = byok ? "byok" : "credits";
    if (payer === "credits" && !routesFor("quality", null).length) return json({ error: "The agent is unavailable right now. Try again later." }, 503);
    const budget = clampBudget(payer, parsed.data.budget);
    const id = randomUUID();

    let creditHoldId: string | null = null;
    if (payer === "credits") {
      const h = await hold(user.userId, budget.maxCredits, `agent run: ${redact(task.slice(0, 120))}`, holdRef(id));
      if (!h.ok) {
        return json({ error: `This run needs up to ${creditLabel(budget.maxCredits)} and you have ${creditLabel(Math.max(0, h.balance))}. Add your own AI provider key to run it for 0 credits, or ask for a smaller budget.` }, 402);
      }
      creditHoldId = h.ref;
    }

    const run = await s
      .createRun({ id, userId: user.userId, slug, task, status: "running", budget, payer, creditHoldId, modelState: { messages: [{ role: "user", text: taskMessage(task, slug) }] } })
      .catch(async (e) => {
        if (creditHoldId) await refund(creditHoldId).catch(() => {});
        throw e;
      });
    if (!run) {
      if (creditHoldId) await refund(creditHoldId).catch(() => {});
      return json({ error: "Too many runs right now. Try again later." }, 429);
    }
    await s.appendEvents(id, [{ type: "status", status: "running", reason: payer === "byok" ? "Runs on your own AI provider, 0 credits." : `Up to ${creditLabel(budget.maxCredits)}; you pay for what it uses.` }]);
    return json({ id, quoteCredits: payer === "credits" ? budget.maxCredits : 0, payer, budget }, 201);
  } catch (e) {
    return errorResponse(e, "create");
  }
}

// The signed-in user's recent runs, and the credit hold a new run would take (0 when they have a
// working own AI provider key, so new runs cost nothing).
export async function GET() {
  const user = await agentUser();
  if ("response" in user) return user.response;
  try {
    const [runs, providers] = await Promise.all([store().listRuns(user.userId, 30), runnableProviders(user.userId).catch((): string[] => [])]);
    const ownKey = providers.some((p) => p === "openai" || p === "anthropic" || p === "groq");
    return json({
      runs: redactDeep(runs.map((r) => ({ ...r, used: usedView(r.used, r.payer) }))),
      quoteCredits: ownKey ? 0 : DEFAULT_BUDGET.credits.maxCredits,
    });
  } catch (e) {
    return errorResponse(e, "list");
  }
}
