// Checks the key vault's crypto and rules without a database or network. Usage: npx tsx scripts/key-vault-check.ts
// Uses a throwaway vault key generated here; never reads KEY_VAULT_KEY and never calls a provider.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { aadFor, cleanKey, last4, open, openVersioned, parseVaultKey, parseVaultVersion, seal, testOutcome, testRequest, KEY_PROVIDERS, KEY_STOPPED_MESSAGE } from "../src/lib/key-vault";
import { byokProvider, byokRoute, hasByok, ourCost, routesFor } from "../src/lib/ai";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

const vault = randomBytes(32);
const fake = "sk-test-" + randomBytes(24).toString("hex"); // not a real key
const aad = aadFor("user_1", "openai");

test("encrypt then decrypt returns the key", () => {
  const s = seal(fake, vault, aad);
  assert.notEqual(s.ciphertext, Buffer.from(fake).toString("base64"));
  assert.ok(!s.ciphertext.includes(fake));
  assert.equal(Buffer.from(s.iv, "base64").length, 12);
  assert.equal(Buffer.from(s.tag, "base64").length, 16);
  assert.equal(open(s, vault, aad), fake);
});
test("every save gets a fresh IV and ciphertext", () => {
  const a = seal(fake, vault, aad);
  const b = seal(fake, vault, aad);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ciphertext, b.ciphertext);
});
test("a tampered ciphertext, IV or tag fails to decrypt", () => {
  const s = seal(fake, vault, aad);
  const flip = (b64: string) => {
    const buf = Buffer.from(b64, "base64");
    buf[0] ^= 1;
    return buf.toString("base64");
  };
  assert.throws(() => open({ ...s, ciphertext: flip(s.ciphertext) }, vault, aad));
  assert.throws(() => open({ ...s, iv: flip(s.iv) }, vault, aad));
  assert.throws(() => open({ ...s, tag: flip(s.tag) }, vault, aad));
  assert.throws(() => open({ ...s, tag: s.tag.slice(0, 8) }, vault, aad), "a short tag is refused");
});
test("the wrong AAD (another user or provider) fails to decrypt", () => {
  const s = seal(fake, vault, aad);
  assert.throws(() => open(s, vault, aadFor("user_2", "openai")));
  assert.throws(() => open(s, vault, aadFor("user_1", "groq")));
});
test("the wrong vault key fails to decrypt", () => {
  const s = seal(fake, vault, aad);
  assert.throws(() => open(s, randomBytes(32), aad));
});
test("the vault key must be 32 bytes of base64", () => {
  assert.equal(parseVaultKey(undefined), null);
  assert.equal(parseVaultKey(""), null);
  assert.equal(parseVaultKey(randomBytes(16).toString("base64")), null);
  assert.ok(parseVaultKey(vault.toString("base64"))?.equals(vault));
});
test("rotation: a row sealed with the previous key opens and asks to be re-sealed", () => {
  const oldKey = randomBytes(32);
  const newKey = randomBytes(32);
  const keys = { current: newKey, version: 2, previous: oldKey };
  const fromOld = seal(fake, oldKey, aad);
  assert.deepEqual(openVersioned(fromOld, 1, keys, aad), { plain: fake, reseal: true });
  const fromNew = seal(fake, newKey, aad);
  assert.deepEqual(openVersioned(fromNew, 2, keys, aad), { plain: fake, reseal: false });
  // A version number that doesn't match the key still opens (GCM tells the keys apart).
  assert.deepEqual(openVersioned(fromOld, 2, keys, aad), { plain: fake, reseal: true });
  assert.deepEqual(openVersioned(fromNew, 1, keys, aad), { plain: fake, reseal: true }, "re-sealed to record the current version");
  // Rotated without the previous key set: old rows can't be read.
  assert.throws(() => openVersioned(fromOld, 1, { current: newKey, version: 2, previous: null }, aad));
  // Neither key, or the wrong AAD: refused.
  assert.throws(() => openVersioned(seal(fake, randomBytes(32), aad), 1, keys, aad));
  assert.throws(() => openVersioned(fromOld, 1, keys, aadFor("user_2", "openai")));
  // No rotation in progress: plain current-key rows.
  assert.deepEqual(openVersioned(seal(fake, vault, aad), 1, { current: vault, version: 1, previous: null }, aad), { plain: fake, reseal: false });
});
test("vault key version parses to a positive whole number, 1 by default", () => {
  assert.equal(parseVaultVersion(undefined), 1);
  assert.equal(parseVaultVersion("3"), 3);
  assert.equal(parseVaultVersion("0"), 1);
  assert.equal(parseVaultVersion("x"), 1);
  assert.equal(parseVaultVersion("1.5"), 1);
});
test("the runtime-failure message fits the last_error column", () => {
  assert.ok(KEY_STOPPED_MESSAGE.length <= 200);
});
test("key shape check and last 4", () => {
  assert.equal(cleanKey(`  ${fake}\n`), fake);
  assert.equal(cleanKey("short"), null);
  assert.equal(cleanKey("has a space in it, which no key does"), null);
  assert.equal(cleanKey(42), null);
  assert.equal(last4(fake), fake.slice(-4));
});
test("test calls: endpoints, headers and outcomes", () => {
  assert.equal(testRequest("openai", fake).url, "https://api.openai.com/v1/models");
  assert.equal(testRequest("groq", fake).url, "https://api.groq.com/openai/v1/models");
  assert.equal(testRequest("openrouter", fake).url, "https://openrouter.ai/api/v1/key");
  assert.equal(testRequest("anthropic", fake).headers["x-api-key"], fake);
  assert.equal(testRequest("anthropic", fake).headers["anthropic-version"], "2023-06-01");
  assert.equal(testRequest("gemini", fake).headers["x-goog-api-key"], fake);
  for (const p of KEY_PROVIDERS) assert.ok(testRequest(p, fake).url.startsWith("https://"), p);
  assert.deepEqual(testOutcome("openai", 200), { ok: true });
  assert.deepEqual(testOutcome("openai", 401), { ok: false, rejected: true, error: "That key was rejected" });
  assert.deepEqual(testOutcome("gemini", 403), { ok: false, rejected: true, error: "That key was rejected" });
  assert.deepEqual(testOutcome("groq", 500), { ok: false, rejected: false, error: "Couldn't reach Groq, try again" });
  assert.deepEqual(testOutcome("anthropic", null), { ok: false, rejected: false, error: "Couldn't reach Anthropic, try again" });
});
test("own-key routing: OpenAI for quality, Groq first otherwise, never our keys", () => {
  assert.equal(hasByok(null), false);
  assert.equal(hasByok({}), false);
  assert.equal(byokProvider("quality", { openai: fake, groq: fake }), "openai");
  assert.equal(byokProvider("answer", { openai: fake, groq: fake }), "groq");
  assert.equal(byokProvider("cheap", { openai: fake }), "openai");
  assert.equal(byokProvider("quality", { groq: fake }), "groq");
  const r = byokRoute("quality", { groq: fake })!;
  assert.equal(r.provider, "groq");
  assert.ok(r.client, "a fresh client on the user's key");
  assert.equal(routesFor("answer", { openai: fake }).length, 1, "no fallback to our keys");
  assert.equal(ourCost(r, { input_tokens: 1_000_000, output_tokens: 1_000_000 } as never), 0, "own-key calls cost us nothing");
});

console.log(`\n${passed} checks passed. Nothing was sent anywhere.`);
