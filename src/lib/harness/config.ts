import type { Budget, Payer } from "./types";

/*
  Every number that bounds an agent run (docs/AGENT_HARNESS.md). Reviewed in one place, like
  src/lib/agent/config.ts for the guide pipeline.
*/

// One credit buys this much model spend on our keys. Settlement: ceil(usd / CREDIT_USD) plus the
// tools' fixed costCredits, at least 1 once any model call ran (./budget creditsFor).
export const CREDIT_USD = 0.03;

// What a run gets when the request doesn't ask for less. On the user's own key, maxUsd is only a
// safety cap on their bill (list prices below) and credits are 0.
export const DEFAULT_BUDGET: Record<Payer, Budget> = {
  credits: { maxSteps: 12, maxToolCalls: 24, maxUsd: 0.3, maxMinutes: 30, maxCredits: 10 },
  byok: { maxSteps: 12, maxToolCalls: 24, maxUsd: 2.0, maxMinutes: 30, maxCredits: 0 },
};

// Hard maxima the API clamps a requested budget to.
export const MAX_BUDGET: Record<Payer, Budget> = {
  credits: { maxSteps: 30, maxToolCalls: 60, maxUsd: 0.9, maxMinutes: 60, maxCredits: 30 },
  byok: { maxSteps: 40, maxToolCalls: 80, maxUsd: 5.0, maxMinutes: 90, maxCredits: 0 },
};

export const MIN_BUDGET: Budget = { maxSteps: 1, maxToolCalls: 1, maxUsd: 0.01, maxMinutes: 1, maxCredits: 1 };

export function clampBudget(payer: Payer, requested?: Partial<Budget>): Budget {
  const base = DEFAULT_BUDGET[payer];
  const max = MAX_BUDGET[payer];
  const pick = (k: keyof Budget, whole: boolean): number => {
    const raw = requested?.[k];
    let v = typeof raw === "number" && Number.isFinite(raw) ? raw : base[k];
    if (whole) v = Math.floor(v);
    return Math.min(max[k], Math.max(payer === "byok" && k === "maxCredits" ? 0 : MIN_BUDGET[k], v));
  };
  return {
    maxSteps: pick("maxSteps", true),
    maxToolCalls: pick("maxToolCalls", true),
    maxUsd: pick("maxUsd", false),
    maxMinutes: pick("maxMinutes", false),
    maxCredits: pick("maxCredits", true),
  };
}

export const HARNESS = {
  // One advance runs inside a Vercel function with maxDuration 300 s. Work stops starting new things
  // at the step deadline so bookkeeping always finishes before the platform kills the function.
  stepDeadlineMs: 240_000,
  modelTimeoutMs: 150_000,
  toolTimeoutMs: 45_000,
  // Minimum time left before a tool is started; otherwise it is deferred to the next step.
  minToolWindowMs: 5_000,
  maxModelOutputTokens: 6_000,
  maxGenerateTokens: 6_000,
  // A tool result is capped before it enters the conversation.
  maxToolResultChars: 12_000,
  maxFetchChars: 40_000,
  maxTaskChars: 2_000,
  maxArtifactChars: 200_000,
  // Run creation limits per user.
  runsPerHour: 10,
  activeRunsPerUser: 3,
  // How long approve and cancel wait for a running advance to release the run.
  lockWaitMs: 4_000,
  eventsPerView: 500,
} as const;

// List prices (USD per 1M tokens) for Claude, used only for the safety cap on the user's own key
// (we never pay for Claude). From the Anthropic model table, checked 2026-12-05; cache reads at 1/20 of input for Opus, 1/10 assumed for Haiku.
export const CLAUDE_PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4.0, output: 20.0, cacheRead: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};
