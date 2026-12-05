import { z } from "zod";
import { defineTool } from "../registry";
import type { ToolContext } from "../types";
import { probeDiscovery, rootDomain, onRoot } from "@/lib/agent/probes";
import {
  buildAuthorizeUrl,
  clientIdSecretKind,
  decodeGoogleAuthError,
  errorCode,
  KNOWN_ENDPOINTS,
  VALIDATES_BEFORE_SIGN_IN,
  looksLikeLoginPage,
  looksLikeLoginUrl,
  matchVerdict,
  redirectUriProblem,
  responseText,
  secretKind,
  type Endpoint,
  type Verdict,
} from "./authorize";
import { probeOnce, type Prober } from "./probe-once";
import { providerPolicies } from "./read-provider-page";
import { libraryGuide, SlugInput, slugFrom } from "./shared";

// Optional hooks on the context, so offline checks and evals can stand in for the network.
// The runner does not need to provide them: the defaults are the real logged-out probes.
export type ProbeHooks = {
  probeOnce?: Prober;
  discoverAuthorize?: (website: string) => Promise<string | null>;
};

const MAX_HOPS = 4;

const defaultDiscover = async (website: string) => (await probeDiscovery(website)).found?.authorization_endpoint ?? null;

const Evidence = z.object({
  status: z.number().nullable(),
  errorCode: z.string().nullable(),
  host: z.string().nullable(),
  hops: z.array(z.object({ host: z.string(), status: z.number() })),
});

const Output = z.object({
  verdict: z.enum(["ok", "needs_sign_in", "redirect_uri_mismatch", "invalid_client", "invalid_scope", "unknown", "unsupported"]),
  provider: z.string(),
  explanation: z.string(),
  authorizeUrl: z.string().nullable(),
  scopesUsed: z.array(z.string()),
  evidence: Evidence,
});
type Output = z.infer<typeof Output>;

const EXPLAIN: Record<Verdict, string> = {
  ok: "The provider checked the client ID and redirect URI before sign-in and sent the request on to its sign-in or consent page. Finish with one real sign-in to confirm the scopes.",
  needs_sign_in: "This provider only checks the client ID and redirect URI after someone signs in, so a signed-out check can't confirm them. Open the authorize URL in a private window and sign in with a test account.",
  redirect_uri_mismatch: "The provider does not have this exact redirect URI registered for the client. Add it in the provider's console character for character (scheme, host, path, trailing slash) and check again.",
  invalid_client: "The provider does not recognise this client ID. Check you copied the client ID (not the secret) from the right app and environment, and that the app is not deleted.",
  invalid_scope: "The client and redirect URI may be fine, but at least one requested scope is not valid or not enabled for this app.",
  unknown: "The response did not clearly show success or a known error. See the evidence, or open the authorize URL in a private window.",
};

const Input = z
  .object({
    slug: SlugInput,
    clientId: z.string().trim().min(1).max(200).describe("The app's public client ID. Never the client secret."),
    redirectUri: z.string().trim().min(1).max(500).describe("The exact redirect (callback) URI the app sends."),
    scopes: z.array(z.string().trim().min(1).max(200)).max(30).optional().describe("Scopes to request. Default: a minimal sign-in scope."),
  })
  .strict()
  .superRefine((v, c) => {
    const secret = clientIdSecretKind(v.clientId);
    if (secret) c.addIssue({ code: "custom", path: ["clientId"], message: `This looks like ${secret}, not a client ID. Never share secrets; pass only the public client ID.` });
    if (!/^[A-Za-z0-9._~:@/+-]+$/.test(v.clientId)) c.addIssue({ code: "custom", path: ["clientId"], message: "clientId has characters a client ID does not use." });
    const uri = redirectUriProblem(v.redirectUri);
    if (uri) c.addIssue({ code: "custom", path: ["redirectUri"], message: uri });
    for (const s of v.scopes ?? []) {
      if (secretKind(s)) c.addIssue({ code: "custom", path: ["scopes"], message: "A scope looks like a secret or token." });
    }
  });

export async function checkRedirect(input: z.infer<typeof Input>, ctx: ToolContext & ProbeHooks): Promise<Output> {
  const guide = libraryGuide(slugFrom(input.slug, ctx));
  const provider = guide.app.slug;
  const empty = { status: null, errorCode: null, host: null, hops: [] };

  let ep: Endpoint | undefined = KNOWN_ENDPOINTS[provider];
  if (!ep) {
    const found = await (ctx.discoverAuthorize ?? defaultDiscover)(guide.app.website).catch(() => null);
    const roots = providerPolicies(guide).map((p) => p.root);
    if (found && found.startsWith("https://") && roots.some((r) => onRoot(found, r))) ep = { url: found };
  }
  if (!ep) {
    return {
      verdict: "unsupported",
      provider,
      explanation: `No known authorize endpoint for ${guide.app.name}, and its domain publishes no OAuth discovery document. Check the redirect URI by hand from the provider's OAuth docs.`,
      authorizeUrl: null,
      scopesUsed: [],
      evidence: empty,
    };
  }

  const scopesUsed = input.scopes?.length ? input.scopes : (ep.defaultScopes ?? []);
  const authorizeUrl = buildAuthorizeUrl(ep, { clientId: input.clientId, redirectUri: input.redirectUri, scopes: scopesUsed });
  const roots = new Set([rootDomain(ep.url), ...providerPolicies(guide).map((p) => p.root)]);
  const onProvider = (u: URL) => [...roots].some((r) => onRoot(u.toString(), r));
  const probe = ctx.probeOnce ?? probeOnce;
  const hops: { host: string; status: number }[] = [];
  const done = (verdict: Verdict, ev: { status: number | null; errorCode: string | null; host: string | null }, extra = ""): Output => ({
    verdict,
    provider,
    explanation: `${EXPLAIN[verdict]}${extra ? ` ${extra}` : ""}`,
    authorizeUrl,
    scopesUsed,
    evidence: { ...ev, hops },
  });

  // Reaching sign-in only proves the client and redirect URI for providers that check them first.
  const reachedSignIn = VALIDATES_BEFORE_SIGN_IN.has(provider) && Boolean(KNOWN_ENDPOINTS[provider]) ? "ok" : "needs_sign_in";

  let url = new URL(authorizeUrl);
  for (let i = 0; i < MAX_HOPS; i++) {
    let hop;
    try {
      hop = await probe(url.toString(), ctx.signal);
    } catch (e) {
      return done("unknown", { status: null, errorCode: null, host: url.hostname }, `The request failed: ${e instanceof Error ? e.message.slice(0, 120) : "network error"}.`);
    }
    hops.push({ host: url.hostname, status: hop.status });
    ctx.log(`check_redirect_uri: ${url.hostname} answered ${hop.status}`);

    if (hop.status >= 300 && hop.status < 400 && hop.location) {
      let next: URL;
      try {
        next = new URL(hop.location, url);
      } catch {
        return done("unknown", { status: hop.status, errorCode: null, host: url.hostname }, "The redirect location was not a valid URL.");
      }
      // An error handed back in the redirect: to the provider's own error page or to the app.
      const said = [next.searchParams.get("error"), next.searchParams.get("error_description"), next.searchParams.get("error_code"), decodeGoogleAuthError(next.toString())]
        .filter(Boolean)
        .join(" ");
      const code = errorCode(`?error=${next.searchParams.get("error") ?? ""}`) ?? errorCode(said);
      const verdict = matchVerdict(said);
      if (verdict) return done(verdict, { status: hop.status, errorCode: code, host: next.hostname });
      if (next.searchParams.get("error")) return done("unknown", { status: hop.status, errorCode: code, host: next.hostname });
      if (!onProvider(next)) {
        return done("unknown", { status: hop.status, errorCode: null, host: next.hostname }, `The provider redirected to ${next.hostname} without an error; the check stops there.`);
      }
      if (looksLikeLoginUrl(next)) return done(reachedSignIn, { status: hop.status, errorCode: null, host: next.hostname });
      url = next;
      continue;
    }

    const text = responseText(hop.body);
    const code = errorCode(hop.body) ?? errorCode(text);
    const verdict = matchVerdict(text);
    if (verdict) return done(verdict, { status: hop.status, errorCode: code, host: url.hostname });
    if (hop.status === 200 && looksLikeLoginPage(hop.body)) return done(reachedSignIn, { status: hop.status, errorCode: null, host: url.hostname });
    if (hop.status === 404 && provider === "github") return done("invalid_client", { status: 404, errorCode: null, host: url.hostname }, "GitHub answers 404 for an unknown client ID.");
    return done("unknown", { status: hop.status, errorCode: code, host: url.hostname });
  }
  return done("unknown", { status: hops.at(-1)?.status ?? null, errorCode: null, host: url.hostname }, "Too many redirects before a sign-in page.");
}

export const checkRedirectUri = defineTool({
  name: "check_redirect_uri",
  description:
    "Check a provider OAuth client's client ID and redirect URI against the live authorize endpoint, logged out and without any secret. Classifies the result as ok, needs_sign_in (provider checks only after sign-in; tell the person to try the authorize URL signed in), redirect_uri_mismatch, invalid_client, invalid_scope, unknown, or unsupported (no known endpoint). Never pass a client secret.",
  risk: "verify",
  input: Input,
  output: Output,
  run: (input, ctx) => checkRedirect(input, ctx as ToolContext & ProbeHooks),
});
