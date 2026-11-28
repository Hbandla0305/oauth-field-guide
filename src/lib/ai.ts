import OpenAI from "openai";
import { MODELS } from "./agent/config";

/*
  Which provider does what.

  cheap    screening input, deciding whether to dig deeper, the evidence audit. Short structured
           output where speed and price matter more than polish: Groq first, OpenAI if Groq fails.
  answer   a quick answer about a guide (chat questions, Slack, MCP): Groq's larger model first,
           OpenAI if it fails.
  quality  writing or revising a guide, drafting documents and review packs: OpenAI first, Groq's
           larger model only if OpenAI fails (outage, rate limit, bad key).

  Live web search exists only on OpenAI, so that path does not go through here.
*/
export type Tier = "cheap" | "answer" | "quality";
export type Provider = "openai" | "groq";
export type Route = { provider: Provider; model: string };

const ROUTES: Record<Tier, Route[]> = {
  cheap: [
    { provider: "groq", model: MODELS.groqSmall },
    { provider: "openai", model: MODELS.fast },
  ],
  answer: [
    { provider: "groq", model: MODELS.groqLarge },
    { provider: "openai", model: MODELS.research },
  ],
  quality: [
    { provider: "openai", model: MODELS.research },
    { provider: "groq", model: MODELS.groqLarge },
  ],
};

const KEYS: Record<Provider, string | undefined> = {
  openai: process.env.OPENAI_API_KEY,
  groq: process.env.GROQ_API_KEY,
};

const clients = new Map<Provider, OpenAI>();
export function client(provider: Provider): OpenAI {
  let c = clients.get(provider);
  if (!c) {
    c = new OpenAI({
      apiKey: KEYS[provider],
      maxRetries: 1,
      ...(provider === "groq" ? { baseURL: "https://api.groq.com/openai/v1" } : {}),
    });
    clients.set(provider, c);
  }
  return c;
}

// Routes for a tier whose provider has a key configured, in order of preference.
export function routes(tier: Tier): Route[] {
  return ROUTES[tier].filter((r) => Boolean(KEYS[r.provider]));
}

// Fields Groq's Responses API rejects (`store`), and the reasoning effort it lacks ("minimal").
// Spread last into a request so the SDK keeps its own typing for everything else.
export function groqSafe(route: Route, effort?: "minimal" | "low" | "medium" | "high"): { store?: undefined; reasoning?: { effort: "low" | "medium" | "high" } } {
  if (route.provider !== "groq") return {};
  return { store: undefined, ...(effort ? { reasoning: { effort: effort === "minimal" ? "low" : effort } } : {}) };
}

function aborted(err: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (err instanceof Error && err.name === "AbortError" && !signal);
}

function describe(err: unknown): string {
  if (err instanceof OpenAI.APIError) return `${err.status ?? "?"} ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}

/**
 * Runs `call` on each route for the tier until one succeeds. `ok` decides whether a result counts
 * (e.g. structured output came back empty). Cancelled requests are never retried elsewhere.
 * Returns the result and the route that produced it, so cost is charged at the right price.
 */
export async function withFallback<T>(
  tier: Tier,
  call: (route: Route) => Promise<T>,
  opts: { signal?: AbortSignal; ok?: (result: T) => boolean; label: string },
): Promise<{ result: T; route: Route }> {
  const available = routes(tier);
  if (!available.length) throw new Error("No AI provider is configured.");
  let last: unknown;
  for (const route of available) {
    try {
      const result = await call(route);
      if (opts.ok && !opts.ok(result)) throw new Error(`${route.model} returned no usable output`);
      return { result, route };
    } catch (err) {
      if (aborted(err, opts.signal)) throw err;
      last = err;
      console.warn(`[ai] ${opts.label}: ${route.provider}/${route.model} failed (${describe(err)})${route === available[available.length - 1] ? "" : ", trying the next provider"}`);
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}
