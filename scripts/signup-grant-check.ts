// Checks who gets the sign-up credits, without a database. Usage: npx tsx scripts/signup-grant-check.ts
// Covers the email normaliser, the disposable-domain check, the email HMAC and the grant decision
// (signupDecision, which SQL.grantSignup in src/lib/credits.ts mirrors). It never connects to anything.
import assert from "node:assert/strict";
import { DISPOSABLE_DOMAINS, DISPOSABLE_REASON, EMAIL_CLAIMED_REASON, SIGNUP_SKIPPED_REASON, SKIP_MESSAGES, SKIP_REASONS, SQL, emailHash, isDisposableEmail, normaliseEmail, signupDecision } from "../src/lib/credits";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

test("Gmail: case, dots, +tags and googlemail.com are one address", () => {
  for (const e of ["Jane.Doe@gmail.com", "janedoe@gmail.com", "j.a.n.e.d.o.e+credits@Gmail.com", " jane.doe+1@googlemail.com ", "JANEDOE@GOOGLEMAIL.COM"]) {
    assert.equal(normaliseEmail(e), "janedoe@gmail.com", e);
  }
});
test("other providers: +tags and case removed, dots kept", () => {
  assert.equal(normaliseEmail("Jane.Doe+x@Example.com"), "jane.doe@example.com");
  assert.equal(normaliseEmail("jane.doe@example.com."), "jane.doe@example.com", "trailing dot on the domain");
  assert.notEqual(normaliseEmail("jane.doe@example.com"), normaliseEmail("janedoe@example.com"));
});
test("not an address: null", () => {
  for (const e of ["", "jane", "@example.com", "jane@", "+tag@example.com"]) assert.equal(normaliseEmail(e), null, e);
});
test("disposable domains, and their subdomains, are recognised", () => {
  assert.ok(DISPOSABLE_DOMAINS.size >= 30);
  assert.equal(isDisposableEmail("x@mailinator.com"), true);
  assert.equal(isDisposableEmail("x@eu.mailinator.com"), true);
  assert.equal(isDisposableEmail("x@yopmail.com"), true);
  assert.equal(isDisposableEmail("x@gmail.com"), false);
  assert.equal(isDisposableEmail("x@notmailinator.com"), false, "a suffix match must be a whole label");
});
test("email hash: HMAC, stable, never the address", () => {
  const a = emailHash("janedoe@gmail.com");
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, emailHash("janedoe@gmail.com"));
  assert.notEqual(a, emailHash("janedoe2@gmail.com"));
  assert.ok(!a.includes("janedoe"));
});
test("grant decision: disposable, then address, then network", () => {
  const base = { disposable: false, emailClaimed: false, network: "net_a", priorGrants: [] };
  assert.equal(signupDecision(base), "signup");
  assert.equal(signupDecision({ ...base, disposable: true, emailClaimed: true }), DISPOSABLE_REASON);
  assert.equal(signupDecision({ ...base, emailClaimed: true }), EMAIL_CLAIMED_REASON, "delete and sign up again: no second grant, ever");
  assert.equal(signupDecision({ ...base, priorGrants: [{ network: "net_a", ageHours: 2 }] }), SIGNUP_SKIPPED_REASON);
  assert.equal(signupDecision({ ...base, priorGrants: [{ network: "net_a", ageHours: 30 }] }), "signup");
  assert.equal(signupDecision({ ...base, network: null, priorGrants: [{ network: null, ageHours: 1 }] }), "signup");
});
test("every skip reason has a message, and the SQL knows every reason", () => {
  for (const r of SKIP_REASONS) {
    assert.ok(SKIP_MESSAGES[r].length > 0, r);
    assert.ok(SQL.grantSignup.includes(`'${r}'`), r);
    assert.ok(!/[–—]/.test(SKIP_MESSAGES[r]), "no en or em dashes in copy");
  }
  assert.ok(SQL.grantSignup.includes("signup_grant"), "checked against the table that outlives accounts");
});

console.log(`\n${passed} checks passed. Nothing was sent anywhere.`);
