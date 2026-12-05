// Bring your own key (docs/PLAN-v2.md, P2): a user's AI provider keys, on the tables in
// migrations/0004_api_keys.sql. Server only: never import this from a client component.
//
// Each key is encrypted with AES-256-GCM before it is stored. The vault key is 32 bytes from env
// KEY_VAULT_KEY (base64). Every save gets a fresh random 12-byte IV, and the user id and provider are
// bound in as additional authenticated data, so a ciphertext copied to another user's row (or to
// another provider) fails to decrypt instead of being used.
//
// Rotation: each row records the key_version that sealed it (migrations/0006). To rotate, set
// KEY_VAULT_KEY_PREVIOUS to the old key, KEY_VAULT_KEY to a new one, and KEY_VAULT_KEY_VERSION to
// the old version plus 1 (it is 1 when unset). A row sealed with the previous key still decrypts,
// and is re-sealed with the current key the first time it is read. Once every row is on the new
// version (select key_version, count(*) from user_api_key group by 1), remove KEY_VAULT_KEY_PREVIOUS.
// Changing KEY_VAULT_KEY without setting the previous one makes every stored key unreadable.
//
// Without KEY_VAULT_KEY, bring-your-own-key is simply unavailable: nothing here throws at import,
// and the account page says so. Keys are never logged, never put in an error message, and never
// sent back to the browser (listKeys returns the provider, last 4 characters and status only).
import { neon } from "@neondatabase/serverless";
import { appDatabaseUrl } from "./database-url";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Byok } from "./ai";

export const KEY_PROVIDERS = ["openai", "anthropic", "gemini", "openrouter", "groq"] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

export const PROVIDER_NAMES: Record<KeyProvider, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  openrouter: "OpenRouter",
  groq: "Groq",
};

// Keys the engine can run on today: OpenAI and Groq through the OpenAI Responses API, Anthropic
// (Claude) through ./providers/anthropic. The others are saved and verified, and wait for support.
export const RUNNABLE: readonly KeyProvider[] = ["openai", "anthropic", "groq"];

export function isKeyProvider(x: unknown): x is KeyProvider {
  return typeof x === "string" && (KEY_PROVIDERS as readonly string[]).includes(x);
}

// ---- Crypto (pure, checked in scripts/key-vault-check.ts) ----

export type Sealed = { ciphertext: string; iv: string; tag: string };

export function aadFor(userId: string, provider: KeyProvider): Buffer {
  return Buffer.from(`oauth-pilot:user_api_key:v1:${userId}:${provider}`, "utf8");
}

export function parseVaultKey(raw: string | undefined): Buffer | null {
  if (!raw) return null;
  const key = Buffer.from(raw.trim(), "base64");
  return key.length === 32 ? key : null;
}

export function seal(plain: string, vaultKey: Buffer, aad: Buffer): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", vaultKey, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

// Throws if the ciphertext, IV, tag, AAD or vault key don't match (GCM authentication).
export function open(sealed: Sealed, vaultKey: Buffer, aad: Buffer): string {
  const iv = Buffer.from(sealed.iv, "base64");
  const tag = Buffer.from(sealed.tag, "base64");
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Malformed sealed key");
  const decipher = createDecipheriv("aes-256-gcm", vaultKey, iv, { authTagLength: 16 });
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(sealed.ciphertext, "base64")), decipher.final()]).toString("utf8");
}

// The vault keys in use: the current one (seals everything new) and, during a rotation, the previous.
export type VaultKeys = { current: Buffer; version: number; previous: Buffer | null };

// Opens a row sealed with either vault key. The key the row's version names is tried first, then the
// other one (GCM authentication tells them apart). `reseal` is true when the row was not sealed with
// the current key, so the caller can store it again under the current version. Throws when neither
// key opens it.
export function openVersioned(sealed: Sealed, rowVersion: number, keys: VaultKeys, aad: Buffer): { plain: string; reseal: boolean } {
  const order: [Buffer, boolean][] = [[keys.current, false]];
  if (keys.previous) order[rowVersion === keys.version ? "push" : "unshift"]([keys.previous, true]);
  let last: unknown;
  for (const [key, old] of order) {
    try {
      return { plain: open(sealed, key, aad), reseal: old || rowVersion !== keys.version };
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export function parseVaultVersion(raw: string | undefined): number {
  const n = Number(raw ?? "1");
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

// A plausible key: printable ASCII with no spaces, 20 to 300 characters. Says nothing about the key
// in its result.
export function cleanKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const k = raw.trim();
  return /^[\x21-\x7e]{20,300}$/.test(k) ? k : null;
}

export function last4(key: string): string {
  return key.slice(-4);
}

// ---- The verification call: the cheapest authenticated read each provider offers ----

// Docs checked 2026-11-29:
//   OpenAI      GET https://api.openai.com/v1/models  (Authorization: Bearer)
//   Groq        GET https://api.groq.com/openai/v1/models  (Authorization: Bearer)
//   OpenRouter  GET https://openrouter.ai/api/v1/key  (Authorization: Bearer; 401 on a bad key)
//   Anthropic   GET https://api.anthropic.com/v1/models  (x-api-key, still supported; anthropic-version 2023-06-01, still a listed version)
//   Gemini      GET https://generativelanguage.googleapis.com/v1beta/models  (x-goog-api-key)
export function testRequest(provider: KeyProvider, key: string): { url: string; headers: Record<string, string> } {
  switch (provider) {
    case "openai":
      return { url: "https://api.openai.com/v1/models", headers: { authorization: `Bearer ${key}` } };
    case "groq":
      return { url: "https://api.groq.com/openai/v1/models", headers: { authorization: `Bearer ${key}` } };
    case "openrouter":
      return { url: "https://openrouter.ai/api/v1/key", headers: { authorization: `Bearer ${key}` } };
    case "anthropic":
      return { url: "https://api.anthropic.com/v1/models?limit=1", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } };
    case "gemini":
      return { url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", headers: { "x-goog-api-key": key } };
  }
}

export type TestResult = { ok: true } | { ok: false; rejected: boolean; error: string };

export function testOutcome(provider: KeyProvider, status: number | null): TestResult {
  if (status !== null && status >= 200 && status < 300) return { ok: true };
  if (status === 401 || status === 403) return { ok: false, rejected: true, error: "That key was rejected" };
  return { ok: false, rejected: false, error: `Couldn't reach ${PROVIDER_NAMES[provider]}, try again` };
}

// One request, 10 seconds, no redirects, nothing cached. The response body is never read or logged.
export async function testKey(provider: KeyProvider, key: string): Promise<TestResult> {
  const { url, headers } = testRequest(provider, key);
  try {
    const res = await fetch(url, { method: "GET", headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    res.body?.cancel().catch(() => {});
    return testOutcome(provider, res.status);
  } catch {
    return testOutcome(provider, null);
  }
}

// ---- Database access ----

export function vaultConfigured(): boolean {
  return parseVaultKey(process.env.KEY_VAULT_KEY) !== null;
}

function vaultKeys(): VaultKeys {
  const current = parseVaultKey(process.env.KEY_VAULT_KEY);
  if (!current) throw new Error("KEY_VAULT_KEY is not set (32 bytes, base64)");
  return { current, version: parseVaultVersion(process.env.KEY_VAULT_KEY_VERSION), previous: parseVaultKey(process.env.KEY_VAULT_KEY_PREVIOUS) };
}

// Same as ./db and ./credits: the app runs as app_runtime.
function sql() {
  const url = appDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

export type KeyStatus = "verified" | "failed";
export type KeyListing = { provider: KeyProvider; last4: string; status: KeyStatus; verifiedAt: string | null; lastError: string | null };

export async function listKeys(userId: string): Promise<KeyListing[]> {
  const rows = await sql().query(
    `select provider, last4, status, verified_at, last_error from user_api_key where user_id = $1 order by provider`,
    [userId],
  );
  return rows.flatMap((r) =>
    isKeyProvider(r.provider)
      ? [{ provider: r.provider, last4: String(r.last4), status: r.status === "verified" ? "verified" : "failed", verifiedAt: r.verified_at ? new Date(r.verified_at).toISOString() : null, lastError: r.last_error ?? null }]
      : [],
  );
}

// Encrypts and stores (one key per provider per user). `status` is the result of the test call. Only
// a verified key replaces a saved one: an unverified key is stored only when there is no key for
// that provider yet, so a key that fails its test never overwrites one that works. True when stored.
export async function saveKey(userId: string, provider: KeyProvider, key: string, status: KeyStatus, lastError: string | null): Promise<boolean> {
  const keys = vaultKeys();
  const s = seal(key, keys.current, aadFor(userId, provider));
  const rows = await sql().query(
    `insert into user_api_key (user_id, provider, ciphertext, iv, tag, last4, status, verified_at, last_error, key_version)
values ($1, $2, $3, $4, $5, $6, $7, case when $7 = 'verified' then now() end, $8, $9)
on conflict (user_id, provider) do update set ciphertext = excluded.ciphertext, iv = excluded.iv, tag = excluded.tag, last4 = excluded.last4,
  status = excluded.status, verified_at = excluded.verified_at, last_error = excluded.last_error, key_version = excluded.key_version, updated_at = now()
  where excluded.status = 'verified'
returning provider`,
    [userId, provider, s.ciphertext, s.iv, s.tag, last4(key), status, lastError?.slice(0, 200) ?? null, keys.version],
  );
  return rows.length > 0;
}

export async function hasKey(userId: string, provider: KeyProvider): Promise<boolean> {
  const rows = await sql().query(`select 1 from user_api_key where user_id = $1 and provider = $2`, [userId, provider]);
  return rows.length > 0;
}

export async function setStatus(userId: string, provider: KeyProvider, status: KeyStatus, lastError: string | null): Promise<void> {
  await sql().query(
    `update user_api_key set status = $3, verified_at = case when $3 = 'verified' then now() else verified_at end, last_error = $4, updated_at = now()
where user_id = $1 and provider = $2`,
    [userId, provider, status, lastError?.slice(0, 200) ?? null],
  );
}

// What the account page shows for a key the provider refused during an AI action.
export const KEY_STOPPED_MESSAGE = "This key stopped working. Replace it or remove it to use credits.";

// The provider refused a saved key at run time (401 or 403): mark it failed so it is no longer used
// and the account page asks for a new one. Never throws (it runs on error paths).
export async function markKeyFailed(userId: string, provider: KeyProvider): Promise<void> {
  try {
    await setStatus(userId, provider, "failed", KEY_STOPPED_MESSAGE);
  } catch (e) {
    console.error("marking a key failed did not work", { provider, error: e instanceof Error ? e.message : "unknown error" });
  }
}

// Decrypts for server use only (an AI request or a re-test). Null when there is no key, or it can't
// be read (vault key rotated, row tampered with); the row is then marked failed so the account page
// asks for the key again.
export async function getKey(userId: string, provider: KeyProvider): Promise<string | null> {
  const rows = await sql().query(`select ciphertext, iv, tag, key_version from user_api_key where user_id = $1 and provider = $2`, [userId, provider]);
  if (!rows.length) return null;
  const row = rows[0];
  try {
    const keys = vaultKeys();
    const aad = aadFor(userId, provider);
    const { plain, reseal } = openVersioned({ ciphertext: row.ciphertext, iv: row.iv, tag: row.tag }, Number(row.key_version ?? 1), keys, aad);
    // Sealed with the previous vault key: store it again under the current one. Only if the row is
    // unchanged since we read it (a save in between wins). Best effort; the key is usable either way.
    if (reseal) {
      const s = seal(plain, keys.current, aad);
      await sql()
        .query(`update user_api_key set ciphertext = $3, iv = $4, tag = $5, key_version = $6 where user_id = $1 and provider = $2 and ciphertext = $7`, [userId, provider, s.ciphertext, s.iv, s.tag, keys.version, row.ciphertext])
        .catch(() => console.error("re-sealing a stored API key failed", { provider }));
    }
    return plain;
  } catch {
    console.error("stored API key could not be decrypted", { userId, provider });
    await setStatus(userId, provider, "failed", "This key can't be read any more. Save it again.").catch(() => {});
    return null;
  }
}

export async function deleteKey(userId: string, provider: KeyProvider): Promise<boolean> {
  const rows = await sql().query(`delete from user_api_key where user_id = $1 and provider = $2 returning provider`, [userId, provider]);
  return rows.length > 0;
}

// The verified keys the engine can run on, without decrypting anything. Null if none.
export async function runnableProviders(userId: string): Promise<KeyProvider[]> {
  if (!vaultConfigured()) return [];
  const rows = await sql().query(`select provider from user_api_key where user_id = $1 and status = 'verified' and provider = any($2::text[])`, [userId, RUNNABLE]);
  return RUNNABLE.filter((p) => rows.some((r) => r.provider === p));
}

// Raised when the user's saved keys couldn't be looked up or read, so the caller stops before
// charging credits instead of silently charging someone who brought their own key.
export class KeyLookupError extends Error {
  constructor() {
    super("Saved AI provider key lookup failed");
    this.name = "KeyLookupError";
  }
}

// The user's keys for one AI action, decrypted, or null when they have no usable key (and then pay
// credits as usual). Throws KeyLookupError on a vault or database problem, or when a key listed as
// verified can't be decrypted (getKey has then marked it failed, so the next request pays credits).
export async function byokFor(userId: string): Promise<Byok | null> {
  let providers: KeyProvider[];
  try {
    providers = await runnableProviders(userId);
  } catch (e) {
    console.error("key lookup failed", e instanceof Error ? e.message : "unknown error");
    throw new KeyLookupError();
  }
  if (!providers.length) return null;
  const byok: Byok = {};
  for (const p of providers) {
    let key: string | null;
    try {
      key = await getKey(userId, p);
    } catch (e) {
      console.error("key lookup failed", { provider: p, error: e instanceof Error ? e.message : "unknown error" });
      throw new KeyLookupError();
    }
    if (!key) {
      console.error("verified key could not be read", { provider: p });
      throw new KeyLookupError();
    }
    if (p === "openai" || p === "groq" || p === "anthropic") byok[p] = key;
  }
  return byok.openai || byok.groq || byok.anthropic ? byok : null;
}

// ---- Per-user limit on key saves and tests (each one makes a request to the provider) ----

export const KEY_ATTEMPTS_PER_HOUR = 10;

// One transaction: a per-user advisory lock (namespace 7205, apart from credits' 7204), prune rows
// older than a day, then insert only while under the limit. True when this attempt is allowed.
export async function takeKeyAttempt(userId: string): Promise<boolean> {
  const db = sql();
  const [, , rows] = await db.transaction([
    db.query(`select pg_advisory_xact_lock(7205, hashtext($1::text))`, [userId]),
    db.query(`delete from user_api_key_attempt where user_id = $1 and created_at < now() - interval '1 day'`, [userId]),
    db.query(
      `with n as (select count(*)::int as n from user_api_key_attempt where user_id = $1::text and created_at > now() - interval '1 hour')
insert into user_api_key_attempt (user_id) select $1::text from n where n.n < $2::int returning 1 as ok`,
      [userId, KEY_ATTEMPTS_PER_HOUR],
    ),
  ]);
  return rows.length > 0;
}
