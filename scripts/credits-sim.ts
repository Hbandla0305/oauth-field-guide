// Documents and checks the credits ledger without a database. Usage: npx tsx scripts/credits-sim.ts
//  1. Prints every SQL statement src/lib/credits.ts runs (the tables are migrations/0003_credits.sql).
//  2. Unit-tests the pure rules (prices, balance, the per-network sign-up rule, messages).
//  3. Replays a user's day on an in-memory copy of the ledger that enforces the same unique indexes
//     and the per-user serialisation of holds, and checks the balance after every step.
// It never connects to anything.
import assert from "node:assert/strict";
import {
  BYOK_PRICE,
  PRICES,
  SIGNUP_CREDITS,
  SQL,
  balanceOf,
  canHold,
  chatAction,
  creditLabel,
  outOfCreditsMessage,
  priceOf,
  signInPath,
  signupGrantAllowed,
} from "../src/lib/credits";

// ---- 1. The SQL ----
console.log("SQL run by src/lib/credits.ts ($1, $2… are bind parameters)\n");
for (const [name, text] of Object.entries(SQL)) {
  console.log(`-- ${name}\n${text};\n`);
}
console.log("-- hold() runs `lockUser` then `hold` in ONE transaction (neon(...).transaction([...])).");
console.log("-- grantSignup() runs `lockNetwork` then `grantSignup` in ONE transaction.\n");

// ---- 2. Pure rules ----
let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

test("prices match the product rules", () => {
  assert.equal(SIGNUP_CREDITS, 5);
  assert.deepEqual({ ...PRICES }, { question: 1, draft: 1, pack: 3, research: 3 });
  assert.equal(BYOK_PRICE, 0);
  for (const p of Object.values(PRICES)) assert.ok(canHold(p, p), "every AI action is a real hold");
});
test("chat task maps to an action", () => {
  assert.equal(chatAction(null), "question");
  assert.equal(chatAction(undefined), "question");
  assert.equal(chatAction("draft"), "draft");
  assert.equal(priceOf(chatAction("pack")), 3);
});
test("balance is the sum of rows", () => {
  assert.equal(balanceOf([]), 0);
  assert.equal(balanceOf([{ amount: 5 }, { amount: -3 }, { amount: 0 }, { amount: 3 }]), 5);
});
test("a hold needs a positive whole price the balance covers", () => {
  assert.equal(canHold(5, 3), true);
  assert.equal(canHold(3, 3), true);
  assert.equal(canHold(2, 3), false);
  assert.equal(canHold(5, 0), false);
  assert.equal(canHold(5, 1.5), false);
  assert.equal(canHold(5, -1), false);
});
test("one sign-up grant per network per day", () => {
  assert.equal(signupGrantAllowed("net_a", []), true);
  assert.equal(signupGrantAllowed("net_a", [{ network: "net_a", ageHours: 3 }]), false);
  assert.equal(signupGrantAllowed("net_a", [{ network: "net_a", ageHours: 25 }]), true, "a day later the network can claim again");
  assert.equal(signupGrantAllowed("net_a", [{ network: "net_b", ageHours: 1 }]), true);
  assert.equal(signupGrantAllowed(null, [{ network: null, ageHours: 1 }]), true, "an unknown network is never matched");
});
test("labels and messages", () => {
  assert.equal(creditLabel(1), "1 credit");
  assert.equal(creditLabel(3), "3 credits");
  assert.equal(outOfCreditsMessage("pack", 2), "You're out of credits. A review pack costs 3 credits and you have 2 credits.");
  assert.equal(outOfCreditsMessage("draft", -1), "You're out of credits. Drafting a document costs 1 credit and you have 0 credits.");
  assert.equal(outOfCreditsMessage("question", 0), "You're out of credits. A question costs 1 credit and you have 0 credits.");
});
test("sign-in link only carries same-site paths", () => {
  assert.equal(signInPath("/guides/github"), "/signin?next=%2Fguides%2Fgithub");
  assert.equal(signInPath("https://evil.example"), "/signin?next=%2F");
});

// ---- 3. Simulation of the ledger rules ----
type Row = { user: string; kind: "grant" | "hold" | "settle" | "refund"; amount: number; reason: string; ref: string | null; network?: string | null; at?: number };

class Ledger {
  rows: Row[] = [];
  private insert(row: Row): boolean {
    // The migration's unique partial indexes; a conflict is `on conflict do nothing`.
    const clash = this.rows.some(
      (r) =>
        (row.kind === "grant" && row.reason === "signup" && r.kind === "grant" && r.reason === "signup" && r.user === row.user) ||
        (row.kind === "hold" && r.kind === "hold" && r.ref === row.ref) ||
        ((row.kind === "settle" || row.kind === "refund") && (r.kind === "settle" || r.kind === "refund") && r.ref === row.ref),
    );
    if (!clash) this.rows.push(row);
    return !clash;
  }
  balance(user: string) {
    return balanceOf(this.rows.filter((r) => r.user === user));
  }
  // Mirrors SQL.grantSignup: one sign-up row per account; 0 credits if another account on the same
  // network got a sign-up grant in the last 24 hours. Calls run serially here, like the network lock.
  grantSignup(user: string, network: string | null = null, nowHours = 0): "granted" | "skipped" | "already" {
    if (this.rows.some((r) => r.user === user && r.kind === "grant")) return "already";
    const prior = this.rows.filter((r) => r.kind === "grant" && r.reason === "signup" && r.user !== user).map((r) => ({ network: r.network ?? null, ageHours: nowHours - (r.at ?? 0) }));
    const ok = signupGrantAllowed(network, prior);
    this.rows.push({ user, kind: "grant", amount: ok ? SIGNUP_CREDITS : 0, reason: ok ? "signup" : "signup-network-claimed", ref: null, network, at: nowHours });
    return ok ? "granted" : "skipped";
  }
  // In Postgres the advisory lock makes holds for one user run one after another; JavaScript is
  // single-threaded, so each call here is already that serial order.
  hold(user: string, amount: number, ref: string) {
    return canHold(this.balance(user), amount) && this.insert({ user, kind: "hold", amount: -amount, reason: "sim", ref });
  }
  close(ref: string, kind: "settle" | "refund") {
    const h = this.rows.find((r) => r.kind === "hold" && r.ref === ref);
    return Boolean(h) && this.insert({ user: h!.user, kind, amount: kind === "refund" ? -h!.amount : 0, reason: h!.reason, ref });
  }
}

test("a day of use: grant once, holds, settle, refund, no double spend", () => {
  const l = new Ledger();
  const u = "user_1";
  assert.equal(l.grantSignup(u), "granted");
  assert.equal(l.grantSignup(u), "already", "second sign-up hook is a no-op");
  assert.equal(l.balance(u), 5);

  assert.equal(l.hold(u, PRICES.pack, "r1"), true);
  assert.equal(l.balance(u), 2, "a hold spends immediately");
  assert.equal(l.close("r1", "settle"), true);
  assert.equal(l.balance(u), 2, "settle is a zero row: the hold was the price");
  assert.equal(l.close("r1", "refund"), false, "a settled hold can't also be refunded");

  assert.equal(l.hold(u, PRICES.research, "r2"), false, "2 credits can't cover research");
  assert.equal(l.hold(u, PRICES.draft, "r3"), true);
  assert.equal(l.close("r3", "refund"), true, "the draft failed");
  assert.equal(l.close("r3", "refund"), false, "a retried refund pays nothing more");
  assert.equal(l.balance(u), 2);

  // Two drafts and a third racing for 2 credits: exactly two win.
  const wins = ["a", "b", "c"].filter((ref) => l.hold(u, PRICES.draft, ref)).length;
  assert.equal(wins, 2);
  assert.equal(l.balance(u), 0);
  assert.equal(l.hold(u, PRICES.draft, "a"), false, "a reused hold id is refused");
  assert.ok(l.rows.every((r) => r.kind !== "hold" || r.amount < 0), "holds are always negative");
});

test("sign-ups from one network: the first gets 5 credits, the next that day gets 0", () => {
  const l = new Ledger();
  assert.equal(l.grantSignup("a", "net_1", 0), "granted");
  assert.equal(l.grantSignup("b", "net_1", 2), "skipped");
  assert.equal(l.balance("b"), 0);
  assert.equal(l.grantSignup("b", "net_1", 3), "already", "a skipped account doesn't get a second try");
  assert.equal(l.grantSignup("c", "net_2", 3), "granted", "another network is unaffected");
  assert.equal(l.grantSignup("d", "net_1", 30), "granted", "the next day the network can claim again");
  assert.equal(l.grantSignup("e", null, 30), "granted", "unknown network: granted");
  assert.equal(l.balance("a"), 5);
  assert.equal(l.hold("b", PRICES.question, "q1"), false, "no credits, so even a question is refused (own key costs 0)");
});

console.log(`\n${passed} checks passed. Nothing was sent to a database.`);
