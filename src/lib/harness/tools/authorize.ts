// Pure parts of check_redirect_uri: known authorize endpoints, secret detection, and how a logged-out
// authorize response is classified. No I/O here, so scripts/harness-tools-check.ts covers it offline.

export type Verdict = "ok" | "needs_sign_in" | "redirect_uri_mismatch" | "invalid_client" | "invalid_scope" | "unknown";

// Live spot-check, 2026-12-05 (made-up client IDs, redirect https://example.com/oauth/callback, signed out):
//   google, youtube, google-ads: invalid_client before sign-in (validated up front).
//   linkedin: invalid_client before sign-in (validated up front).
//   microsoft: 200 sign-in page with no AADSTS code, even for a fake client ID.
//   github: 302 to /login. atlassian: 302 to id.atlassian.com. zoom: 302 to its sign-in.
//   slack, dropbox, hubspot, notion: 200 page with no clear signal.
// So most providers only check client_id and redirect_uri after someone signs in. Reaching a sign-in
// page proves nothing for them: only providers in this list may return "ok"; the rest (and every
// provider found through OAuth discovery) return "needs_sign_in". Errors shown before sign-in
// (redirect_uri_mismatch, invalid_client, invalid_scope) still count for any provider.
export const VALIDATES_BEFORE_SIGN_IN: ReadonlySet<string> = new Set(["google", "youtube", "google-ads", "linkedin"]);

export type Endpoint = {
  url: string;
  // Extra fixed parameters the provider needs.
  extra?: Record<string, string>;
  scopeParam?: string; // default "scope"
  scopeSeparator?: string; // default " "
  defaultScopes?: string[];
};

export const KNOWN_ENDPOINTS: Record<string, Endpoint> = {
  google: { url: "https://accounts.google.com/o/oauth2/v2/auth", defaultScopes: ["openid", "email"] },
  youtube: { url: "https://accounts.google.com/o/oauth2/v2/auth", defaultScopes: ["openid", "email"] },
  "google-ads": { url: "https://accounts.google.com/o/oauth2/v2/auth", defaultScopes: ["openid", "email"] },
  microsoft: { url: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", defaultScopes: ["openid", "profile"] },
  github: { url: "https://github.com/login/oauth/authorize", defaultScopes: [] },
  slack: { url: "https://slack.com/oauth/v2/authorize", scopeSeparator: ",", defaultScopes: [] },
  atlassian: { url: "https://auth.atlassian.com/authorize", extra: { audience: "api.atlassian.com", prompt: "consent" }, defaultScopes: ["read:me"] },
  zoom: { url: "https://zoom.us/oauth/authorize", defaultScopes: [] },
  linkedin: { url: "https://www.linkedin.com/oauth/v2/authorization", defaultScopes: ["openid", "profile"] },
  dropbox: { url: "https://www.dropbox.com/oauth2/authorize", defaultScopes: [] },
  hubspot: { url: "https://app.hubspot.com/oauth/authorize", defaultScopes: ["oauth"] },
  notion: { url: "https://api.notion.com/v1/oauth/authorize", extra: { owner: "user" }, defaultScopes: [] },
};

const STATE = "oauth-pilot-check";

export function buildAuthorizeUrl(ep: Endpoint, a: { clientId: string; redirectUri: string; scopes?: string[] }): string {
  const u = new URL(ep.url);
  u.searchParams.set("client_id", a.clientId);
  u.searchParams.set("redirect_uri", a.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", STATE);
  for (const [k, v] of Object.entries(ep.extra ?? {})) u.searchParams.set(k, v);
  const scopes = a.scopes?.length ? a.scopes : (ep.defaultScopes ?? []);
  if (scopes.length) u.searchParams.set(ep.scopeParam ?? "scope", scopes.join(ep.scopeSeparator ?? " "));
  return u.toString();
}

// Things that are secrets, not client IDs or redirect URIs. Client IDs are public; a secret pasted by
// mistake must never be sent anywhere or stored in a run.
const SECRET_PATTERNS: [RegExp, string][] = [
  [/GOCSPX-/i, "a Google client secret"],
  [/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/, "a GitHub token"],
  [/\bxox[abposre]-[A-Za-z0-9-]{8,}/, "a Slack token"],
  [/\bxapp-[A-Za-z0-9-]{8,}/, "a Slack app token"],
  [/\b(sk|rk)[-_](live|test|proj|ant)[-_A-Za-z0-9]{8,}/, "an API secret key"],
  [/\bsk-[A-Za-z0-9_-]{20,}/, "an API secret key"],
  [/\bAIza[0-9A-Za-z_-]{30,}/, "a Google API key"],
  // Microsoft Entra client secrets: three characters, a digit, "Q~", then 30 or more.
  [/^[A-Za-z0-9_.-]{3}\dQ~[A-Za-z0-9_.~-]{28,}$/, "a Microsoft client secret"],
  [/(client_secret|clientsecret|secret|password|access_token|refresh_token)\s*[=:]/i, "a secret parameter"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/^Bearer\s+/i, "a bearer token"],
];

// GitHub and Slack client secrets are 40 and 32 hex characters; no client ID we check looks like that.
const HEX_SECRET = /^[a-f0-9]{32}$|^[a-f0-9]{40}$/i;

export function secretKind(value: string): string | null {
  for (const [re, kind] of SECRET_PATTERNS) if (re.test(value)) return kind;
  return null;
}

export function clientIdSecretKind(clientId: string): string | null {
  return secretKind(clientId) ?? (HEX_SECRET.test(clientId) ? "a client secret (32 or 40 hex characters)" : null);
}

export function redirectUriProblem(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "redirectUri is not a valid URL";
  }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname))) {
    return "redirectUri must be https (http is only for localhost)";
  }
  if (u.username || u.password) return "redirectUri must not contain credentials";
  for (const [k, v] of u.searchParams) {
    if (/secret|token|password|api[_-]?key/i.test(k) || secretKind(v)) return "redirectUri must not carry a secret or token";
  }
  if (u.hash) return "redirectUri must not have a #fragment";
  return null;
}

// --- Classification ------------------------------------------------------------------------------

const MISMATCH = [
  /redirect_uri_mismatch/i,
  /AADSTS50011/,
  /bad_redirect_uri/i,
  /redirect[_ ]uri did not match/i,
  /redirect_uri is not associated/i,
  /invalid[_ ]redirect[_ ]uri/i,
  /redirect[_ ]uri .{0,40}(isn['’]?t|is not|not) (registered|allowed|valid|whitelisted)/i,
];
const INVALID_CLIENT = [
  /\binvalid_client(_id)?\b/i,
  /\bunauthorized_client\b/i,
  /AADSTS700016/,
  /AADSTS7000215/,
  /OAuth client was not found/i,
  /\bdeleted_client\b/i,
  /client[_ ]id .{0,30}(is )?(invalid|not found|unknown)/i,
  /application with identifier .{0,80} was not found/i,
];
const INVALID_SCOPE = [/\binvalid_scope\b/i, /AADSTS70011/, /AADSTS650053/, /\bbad_scope\b|\binvalid_scopes?\b/i, /scope .{0,40}(is )?(invalid|not (allowed|valid|authorized))/i];

const LOGIN_PATH = /(^|\/)(login|signin|sign_in|sign-in|servicelogin|identifier|oauthchooseaccount|accountchooser|consent|session|authorize\/(consent|resume))(\/|$|\?)/i;
const LOGIN_BODY = [/type=["']?password/i, /name=["']?loginfmt/i, /"urlPost"\s*:/, /\$Config\s*=/, /<form[^>]+(login|signin|session)/i, /id=["']?signin/i];

export function matchVerdict(text: string): Exclude<Verdict, "ok" | "needs_sign_in" | "unknown"> | null {
  if (MISMATCH.some((re) => re.test(text))) return "redirect_uri_mismatch";
  if (INVALID_SCOPE.some((re) => re.test(text))) return "invalid_scope";
  if (INVALID_CLIENT.some((re) => re.test(text))) return "invalid_client";
  return null;
}

// A standard OAuth error code from a redirect's query or a JSON body, sanitized.
export function errorCode(text: string): string | null {
  const m = text.match(/(?:[?&#]|^)error=([a-z0-9_.-]{1,60})/i) ?? text.match(/"error"\s*:\s*"([a-z0-9_.-]{1,60})"/i) ?? text.match(/\b(AADSTS\d{5,7})\b/);
  return m ? m[1] : null;
}

// Google sends some errors as /signin/oauth/error?authError=<base64>; the decoded text names the error.
export function decodeGoogleAuthError(location: string): string {
  try {
    const v = new URL(location).searchParams.get("authError");
    if (!v) return "";
    return Buffer.from(v.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("latin1");
  } catch {
    return "";
  }
}

export function looksLikeLoginUrl(u: URL): boolean {
  return LOGIN_PATH.test(u.pathname) || (/^(signin|login)\./i.test(u.hostname) && !/authorize/i.test(u.pathname));
}

export function looksLikeLoginPage(body: string): boolean {
  return LOGIN_BODY.some((re) => re.test(body));
}

// Text with markup removed, for classification only (never returned).
export const visibleText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

// What a response says, for classification: visible text plus the error fields Microsoft keeps in its
// page config script (the rest of that script is a string table that would match everything).
export function responseText(body: string): string {
  const ms = [...body.matchAll(/"(strServiceExceptionMessage|iErrorCode|strMainMessage)"\s*:\s*"?([^",}]{1,300})/g)].map((m) => m[2]);
  const code = ms.find((v) => /^\d{5,7}$/.test(v));
  return [visibleText(body), ...ms, code ? `AADSTS${code}` : ""].join(" ");
}
