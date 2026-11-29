// Checks the key vault's crypto and rules without a database or network. Usage: npx tsx scripts/key-vault-check.ts
// Uses a throwaway vault key generated here; never reads KEY_VAULT_KEY and never calls a provider.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { aadFor, cleanKey, last4, open, parseVaultKey, seal, testOutcome, testRequest, KEY_PROVIDERS } from "../src/lib/key-vault";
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
