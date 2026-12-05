import { CREDIT_USD } from "./config";
import type { Budget, Payer, Used } from "./types";

/*
  Budget accounting for a run (docs/AGENT_HARNESS.md rules 3 and 4). Pure functions: the runner
  calls them before every model step and tool call, and the check script tests them directly.
*/

// What agent_run.used stores. `usd` is what the model calls cost: our spend on our keys, or the
// list price on the user's own key (only for the safety cap; it is never charged).
export type Usage = {
  steps: number;
  toolCalls: number;
  usd: number;
  modelCalls: number;
  toolCredits: number;
  activeMs: number;
};

export const ZERO_USAGE: Usage = { steps: 0, toolCalls: 0, usd: 0, modelCalls: 0, toolCredits: 0, activeMs: 0 };

export function normaliseUsage(raw: unknown): Usage {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const n = (k: keyof Usage) => (typeof r[k] === "number" && Number.isFinite(r[k]) ? (r[k] as number) : 0);
  return { steps: n("steps"), toolCalls: n("toolCalls"), usd: n("usd"), modelCalls: n("modelCalls"), toolCredits: n("toolCredits"), activeMs: n("activeMs") };
}

// Credits a run has used so far: ceil(usd / CREDIT_USD), at least 1 once any model call ran, plus
// the tools' fixed costs. 0 on the user's own key. The 1e-9 keeps float noise (0.06/0.03 =
// 2.0000000000000004) from rounding up a whole credit.
export function creditsFor(u: Usage, payer: Payer): number {
  if (payer === "byok") return 0;
  const model = u.modelCalls > 0 ? Math.max(1, Math.ceil(u.usd / CREDIT_USD - 1e-9)) : 0;
  return model + u.toolCredits;
}

// The final charge: what was used, never more than the hold. The rest goes back.
export function settlement(held: number, u: Usage, payer: Payer): { charge: number; refund: number } {
  if (payer === "byok" || held <= 0) return { charge: 0, refund: Math.max(0, held) };
  const charge = Math.min(held, creditsFor(u, payer));
  return { charge, refund: held - charge };
}

export function usedView(u: Usage, payer: Payer): Used {
  return { steps: u.steps, toolCalls: u.toolCalls, usd: Math.round(u.usd * 1e6) / 1e6, credits: creditsFor(u, payer), minutes: Math.round((u.activeMs / 60_000) * 10) / 10 };
}

const s = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Why the run can't take another model step, or null when it can.
export function stepBlocked(b: Budget, u: Usage, payer: Payer): string | null {
  if (u.steps >= b.maxSteps) return `Reached the step limit (${s(b.maxSteps, "step")}).`;
  if (u.usd >= b.maxUsd) return payer === "byok" ? `Reached the spending cap for your AI provider ($${b.maxUsd.toFixed(2)}).` : `Reached the spending limit ($${b.maxUsd.toFixed(2)}).`;
  if (u.activeMs >= b.maxMinutes * 60_000) return `Reached the time limit (${s(b.maxMinutes, "minute")} of work).`;
  // Another model call costs at least part of a credit, so a run already at its credit limit stops.
  if (payer === "credits" && creditsFor(u, payer) >= b.maxCredits && u.modelCalls > 0) return `Used all ${s(b.maxCredits, "credit")} this run was allowed.`;
  return null;
}

// Why one more tool call (with this fixed credit cost) can't run, or null when it can.
export function toolBlocked(b: Budget, u: Usage, payer: Payer, costCredits = 0): string | null {
  if (u.toolCalls >= b.maxToolCalls) return `Reached the tool call limit (${s(b.maxToolCalls, "call")}).`;
  if (u.activeMs >= b.maxMinutes * 60_000) return `Reached the time limit (${s(b.maxMinutes, "minute")} of work).`;
  if (payer === "credits" && costCredits > 0 && creditsFor(u, payer) + costCredits > b.maxCredits) return `This tool costs ${s(costCredits, "credit")} and the run has no credits left for it.`;
  return null;
}

// Whether a generate() call from inside a tool may start.
export function generateBlocked(b: Budget, u: Usage, payer: Payer): string | null {
  if (u.usd >= b.maxUsd) return "The run's spending limit is used up.";
  if (payer === "credits" && creditsFor(u, payer) >= b.maxCredits && u.modelCalls > 0) return "The run's credits are used up.";
  return null;
}
