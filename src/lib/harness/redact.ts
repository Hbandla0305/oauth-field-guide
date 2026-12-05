/*
  Secret redaction for everything the harness stores or returns (docs/AGENT_HARNESS.md rule 6).
  Applied to events before they are stored, to tool results before they enter the conversation,
  and again to every API response. Errs on the side of redacting: a long random-looking token is
  replaced even if it turns out to be harmless.
*/

export const REDACTED = "[redacted]";

// Order matters: specific key formats first, generic ones last.
const PATTERNS: RegExp[] = [
  // Anthropic, then OpenAI style keys (sk-, sk-proj-, sk-ant-...).
  /\bsk-ant-[A-Za-z0-9_-]{8,}/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  // Groq.
  /\bgsk_[A-Za-z0-9]{16,}/g,
  // Slack tokens (xoxb-, xoxp-, xoxa-, xoxr-, xoxs-, xoxe.xoxp-...).
  /\bxox[a-z]?[a-z.]*-[A-Za-z0-9-]{8,}/gi,
  // GitHub tokens.
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  // Google OAuth client secrets.
  /\bGOCSPX-[A-Za-z0-9_-]{10,}/g,
  // Google API keys.
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  // Stripe-style live/test secrets.
  /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g,
  // AWS access key ids.
  /\bAKIA[0-9A-Z]{16}\b/g,
  // JSON Web Tokens.
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
];

// "Authorization: Bearer x", "Bearer x", "Basic x"
const BEARER = /\b(Bearer|bearer|Basic)(\s+)(?=[A-Za-z._~+/=-]*[0-9])[A-Za-z0-9._~+/=-]{12,}/g;
// client_secret=..., "client_secret": "...", api_key: ..., password=..., refresh_token=...
const KEY_VALUE =
  /\b(client[_-]?secret|api[_-]?key|apikey|secret[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|password|passwd|private[_-]?key|signing[_-]?secret|x-api-key)("?\s*[:=]\s*"?)([^\s"'&,;}]{4,})/gi;
// PEM private keys.
const PEM = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
// Long hex (32+) or base64-ish (40+, mixed case and digits) runs: likely secrets.
const LONG_HEX = /\b[a-f0-9]{32,}\b/gi;
const LONG_B64 = /(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/_-]{40,}={0,2}(?![A-Za-z0-9+/_-])/g;

function looksRandom(s: string): boolean {
  // Words joined by dashes and URL paths are long too: require letters and digits, and for anything
  // with a slash (a path) a long mixed-case run as well.
  if (!/[0-9]/.test(s) || !/[A-Za-z]/.test(s)) return false;
  if (!s.includes("/")) return true;
  return s.length >= 64 && /[A-Z]/.test(s) && /[a-z]/.test(s);
}

export function redact(text: string): string {
  if (!text) return text;
  let out = text.replace(PEM, REDACTED);
  for (const p of PATTERNS) out = out.replace(p, REDACTED);
  out = out.replace(BEARER, (_m, kind: string, space: string) => `${kind}${space}${REDACTED}`);
  out = out.replace(KEY_VALUE, (_m, key: string, sep: string, value: string) => (value === REDACTED ? `${key}${sep}${value}` : `${key}${sep}${REDACTED}`));
  out = out.replace(LONG_HEX, REDACTED);
  out = out.replace(LONG_B64, (m) => (looksRandom(m) ? REDACTED : m));
  return out;
}

const SECRET_KEYS = /^(client[_-]?secret|api[_-]?key|apikey|secret|password|passwd|access[_-]?token|refresh[_-]?token|id[_-]?token|private[_-]?key|authorization|x-api-key|signing[_-]?secret)$/i;

// Redacts every string inside a JSON-like value, and drops values stored under secret-looking keys.
export function redactDeep<T>(value: T, depth = 0): T {
  if (depth > 12) return value;
  if (typeof value === "string") return redact(value) as T;
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, depth + 1)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEYS.test(k) && v !== null && v !== undefined && v !== "" ? REDACTED : redactDeep(v, depth + 1);
    }
    return out as T;
  }
  return value;
}
