import OpenAI from "openai";
import { MODELS, costOf } from "./agent/config";
import { CLAUDE_MODELS, claudeStatus } from "./providers/anthropic";

/*
  Which provider does what.

  cheap    screening input, deciding whether to dig deeper, the evidence audit. Short structured
           output where speed and price matter more than polish: Groq first, OpenAI if Groq fails.
  answer   a quick answer about a guide (chat questions, Slack, MCP): Groq's larger model first,
           OpenAI if it fails.
  quality  writing or revising a guide, drafting documents and review packs: OpenAI first, Groq's
           larger model only if OpenAI fails (outage, rate limit, bad key).

  Live web search exists only on OpenAI, so that path does not go through here.

  Bring your own key: when a signed-in user has a verified OpenAI, Anthropic (Claude) or Groq key, an
  AI action runs on their key alone (one route, never falling back to ours) and costs them no
  credits. For quality work Claude is preferred, then OpenAI, then Groq; for cheap and answer work
  Groq, then Claude, then OpenAI, each using whichever keys they have. Claude routes run through
  ./providers/anthropic (Claude Opus 5.5 for quality and answers, Claude Haiku 5.5 for cheap checks)
  via the call site's `claude` handler. If their key fails, the error tells them to check it; nothing
  was charged, so nothing is refunded.
*/
export type Tier = "cheap" | "answer" | "quality";
export type Provider = "openai" | "groq" | "anthropic";
// `client` is set only on an OpenAI or Groq bring-your-own-key route: a fresh client holding the
// user's key. A Claude route carries the user's key in `apiKey` instead (Claude is BYOK only).
export type Route = { provider: Provider; model: string; client?: OpenAI; apiKey?: string };

// A user's decrypted keys for one request (byokFor in ./key-vault). Server only, never logged.
export type Byok = { openai?: string; groq?: string; anthropic?: string };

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

// Our own keys. Anthropic is bring-your-own-key only for now.
const KEYS: Record<Provider, string | undefined> = {
  openai: process.env.OPENAI_API_KEY,
  groq: process.env.GROQ_API_KEY,
  anthropic: undefined,
};

const BASE_URL: Partial<Record<Provider, string>> = { groq: "https://api.groq.com/openai/v1" };

const clients = new Map<Provider, OpenAI>();
export function client(provider: Provider): OpenAI {
  let c = clients.get(provider);
  if (!c) {
    c = new OpenAI({
      apiKey: KEYS[provider],
      maxRetries: 1,
      ...(BASE_URL[provider] ? { baseURL: BASE_URL[provider] } : {}),
    });
    clients.set(provider, c);
  }
  return c;
}

// A fresh client for one request on the user's key. Never cached, so a key doesn't outlive its request.
export function userClient(provider: Provider, apiKey: string): OpenAI {
  return new OpenAI({ apiKey, maxRetries: 1, ...(BASE_URL[provider] ? { baseURL: BASE_URL[provider] } : {}) });
}

// Routes for a tier whose provider has a key configured, in order of preference.
export function routes(tier: Tier): Route[] {
  return ROUTES[tier].filter((r) => Boolean(KEYS[r.provider]));
}

export function hasByok(byok: Byok | null | undefined): byok is Byok {
  return Boolean(byok?.openai || byok?.groq || byok?.anthropic);
}

// Which of the user's keys a tier runs on.
export function byokProvider(tier: Tier, byok: Byok): Provider | null {
  const order: Provider[] = tier === "quality" ? ["anthropic", "openai", "groq"] : ["groq", "anthropic", "openai"];
  return order.find((p) => Boolean(byok[p])) ?? null;
}

// The one route a tier runs on with the user's own key, same models as ours.
export function byokRoute(tier: Tier, byok: Byok): Route | null {
  const provider = byokProvider(tier, byok);
  if (!provider) return null;
  if (provider === "anthropic") return { provider, model: tier === "cheap" ? CLAUDE_MODELS.cheap : CLAUDE_MODELS.quality, apiKey: byok.anthropic };
  const model = ROUTES[tier].find((r) => r.provider === provider)!.model;
  return { provider, model, client: userClient(provider, byok[provider]!) };
}

// Our routes, or the user's single route when they brought a key.
export function routesFor(tier: Tier, byok?: Byok | null): Route[] {
  if (!hasByok(byok)) return routes(tier);
  const r = byokRoute(tier, byok);
  return r ? [r] : [];
}

export function clientFor(route: Route): OpenAI {
  if (route.provider === "anthropic") throw new Error("Claude routes run through the call's claude handler");
  return route.client ?? client(route.provider);
}

// What a call cost us: nothing when it ran on the user's key, so our spend ledger doesn't count it.
export function ourCost(route: Route, usage: Parameters<typeof costOf>[1], searches = 0): number {
  return route.client || route.apiKey ? 0 : costOf(route.model, usage, searches);
}

const NAMES: Record<Provider, string> = { openai: "OpenAI", groq: "Groq", anthropic: "Anthropic" };

// Raised when the user's own key failed. The message is ours and holds no key material: provider
// error messages can echo part of the key, so they are never passed on or logged.
export class ByokError extends Error {
  constructor(
    readonly provider: Provider,
    readonly status: number | null,
  ) {
    super(
      status === 401 || status === 403
        ? `Your ${NAMES[provider]} key was rejected. Check it on your account page.`
        : status === 429
          ? `Your ${NAMES[provider]} key hit its rate limit or quota. Check it on your account page, or try again later.`
          : `The request on your ${NAMES[provider]} key failed. Check the key on your account page, or try again.`,
    );
    this.name = "ByokError";
  }
}

export function byokError(route: Route, err: unknown): ByokError {
  if (err instanceof ByokError) return err;
  const status = err instanceof OpenAI.APIError ? (err.status ?? null) : claudeStatus(err);
  return new ByokError(route.provider, status);
}

// "groq safe" request fields: see below.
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
 * With `byok`, runs once on the user's key and throws a ByokError if that fails.
 */
export async function withFallback<T>(
  tier: Tier,
  call: (route: Route) => Promise<T>,
  // `claude` runs the same request on a Claude route (the user's Anthropic key). It returns the
  // fields the call site reads (`output_parsed`, `output_text`, `usage`) in the same shape.
  opts: { signal?: AbortSignal; ok?: (result: T) => boolean; label: string; byok?: Byok | null; claude?: (apiKey: string, model: string) => Promise<unknown> },
): Promise<{ result: T; route: Route }> {
  if (hasByok(opts.byok)) {
    const route = byokRoute(tier, opts.byok)!;
    try {
      let result: T;
      if (route.provider === "anthropic") {
        if (!opts.claude) throw new Error(`${opts.label} cannot run on Claude yet`);
        result = (await opts.claude(route.apiKey!, route.model)) as T;
      } else {
        result = await call(route);
      }
      if (opts.ok && !opts.ok(result)) throw new Error(`${route.model} returned no usable output`);
      return { result, route };
    } catch (err) {
      if (aborted(err, opts.signal)) throw err;
      const e = byokError(route, err);
      console.warn(`[ai] ${opts.label}: user key on ${route.provider}/${route.model} failed (${e.status ?? "no status"})`);
      throw e;
    }
  }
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
