// Every number that bounds cost lives here, so the guardrails can be reviewed in one place.
// Prices, USD per 1M tokens: OpenAI https://developers.openai.com/api/docs/pricing (checked 2026-10-19);
// Groq https://console.groq.com/docs/models (checked 2026-11-29).

export const MODELS = {
  research: "gpt-5-mini", // writing the guide, drafts and review packs (quality matters)
  fast: "gpt-5-nano", // OpenAI fallback for the cheap steps
  groqSmall: "openai/gpt-oss-20b", // input screening, gap check, evidence audit
  groqLarge: "openai/gpt-oss-120b", // quick answers about a guide; fallback for research
} as const;

const PRICES: Record<string, { input: number; cachedInput: number; output: number }> = {
  "gpt-5-mini": { input: 0.25, cachedInput: 0.025, output: 2.0 },
  "gpt-5-nano": { input: 0.05, cachedInput: 0.005, output: 0.4 },
  // Groq lists no cached-input discount; charge cached tokens at the full rate.
  "openai/gpt-oss-20b": { input: 0.075, cachedInput: 0.075, output: 0.3 },
  "openai/gpt-oss-120b": { input: 0.15, cachedInput: 0.15, output: 0.6 },
};

export const WEB_SEARCH_USD_PER_CALL = 0.01;

export const LIMITS = {
  // House caps: spend on our AI keys by anonymous visitors (accounts off, Slack, MCP answers).
  // Signed-in requests paid with credits, and requests on the user's own key, skip the dollar caps
  // and keep the per-IP rate limits.
  monthlyBudgetUsd: 1.8, // rolling 30 days, $0.20 under the $2 ceiling
  totalBudgetUsd: 1.8, // read only by scripts/spend.ts (a printout); the cap in force is monthlyBudgetUsd
  dailyBudgetUsd: 1.0, // so one bad day can't use up the month; per-network caps stop one abuser
  // Held while a run is in flight, then replaced by the real cost (about $0.02). Worst case if
  // every call hits its output cap: research and revise 24k tokens each on gpt-5-mini (~$0.05
  // each), plus 6 web searches on the fallback path ($0.06): about $0.15.
  reservePerRunUsd: 0.15,
  maxSearchesPerRun: 6,
  maxOutputTokens: { screen: 2_000, research: 24_000, audit: 16_000, gaps: 2_000 },
  runsPerIpPerHour: 10,
  runsPerIpPerDay: 25,
  failureMinimumUsd: 0.05, // charged for a failed run: covers one call failing after it spent tokens
  perIpUsdPerDay: 0.2, // settled spend per IP (or IPv6 /64), research and chat together: ~8 new guides
  chatHeadroomUsd: 0.1, // of the daily budget, kept for chat so heavy research can't switch chat off
  runsPerDay: 40, // ~40 runs at ~$0.03 stays well under the $1.80 cap, which is the real stop
  runTimeoutMs: 240_000,
  inputMaxLength: 80,
  chat: {
    reservePerMessageUsd: 0.02, // covers the longest task (a review pack)
    perIpPerHour: 20,
    perIpPerDay: 100,
    perDay: 300,
    maxTurns: 8, // messages in one conversation, both sides
    maxQuestionLength: 500,
    maxOutputTokens: 1_200,
    // Tasks the assistant performs for the user produce longer, finished output.
    maxOutputTokensDraft: 3_000,
    maxOutputTokensPack: 6_000,
  },
  // The investigate loop: after drafting, the agent may ask up to this many follow-up questions.
  agent: {
    maxGapSearches: 2,
    maxNewPages: 4,
  },
  firecrawl: {
    totalCredits: 400, // hard cap across all runs; free tier is enough for dev + demo
    reservePerRun: 30,
    perIpPerDay: 150, // credits per IP (or IPv6 /64) per day, every run including bring-your-own-key ones
    resultsPerQuery: 4,
    maxPages: 8,
    maxCharsPerPage: 12_000,
  },
} as const;

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  input_tokens_details?: { cached_tokens?: number } | null;
};

export function costOf(model: string, usage: Usage | undefined | null, searches = 0): number {
  const price = PRICES[model];
  if (!price) throw new Error(`No price configured for ${model}`);
  const cached = usage?.input_tokens_details?.cached_tokens ?? 0;
  const uncached = (usage?.input_tokens ?? 0) - cached;
  return (
    (uncached * price.input + cached * price.cachedInput + (usage?.output_tokens ?? 0) * price.output) / 1_000_000 +
    searches * WEB_SEARCH_USD_PER_CALL
  );
}

export function generationEnabled(): boolean {
  return process.env.GENERATION_ENABLED !== "false" && Boolean(process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY) && Boolean(process.env.APP_DATABASE_URL || process.env.DATABASE_URL);
}
