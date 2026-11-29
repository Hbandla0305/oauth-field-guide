// Documents and checks the credits ledger without a database. Usage: npx tsx scripts/credits-sim.ts
//  1. Prints every SQL statement src/lib/credits.ts runs (the tables are migrations/0003_credits.sql).
//  2. Unit-tests the pure rules (prices, balance, free questions, messages).
//  3. Replays a user's day on an in-memory copy of the ledger that enforces the same unique indexes
//     and the per-user serialisation of holds, and checks the balance after every step.
// It never connects to anything.
import assert from "node:assert/strict";
import {
  FREE_QUESTIONS_PER_DAY,
  PRICES,
  SIGNUP_CREDITS,
  SQL,
  balanceOf,
  canHold,
  chatAction,
  creditLabel,
  freeQuestionsLeft,
  outOfCreditsMessage,
  priceOf,
  signInPath,
} from "../src/lib/credits";

// ---- 1. The SQL ----
console.log("SQL run by src/lib/credits.ts ($1, $2… are bind parameters)\n");
for (const [name, text] of Object.entries(SQL)) {
  console.log(`-- ${name}\n${text};\n`);
}
console.log("-- hold() runs `lockUser` then `hold` in ONE transaction (neon(...).transaction([...])).\n");

// ---- 2. Pure rules ----
let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

test("prices match the product rules", () => {
  assert.equal(SIGNUP_CREDITS, 5);
  assert.equal(FREE_QUESTIONS_PER_DAY, 10);
  assert.deepEqual({ ...PRICES }, { question: 0, draft: 1, pack: 3, research: 3 });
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
test("free questions left never goes negative", () => {
  assert.equal(freeQuestionsLeft(0), 10);
  assert.equal(freeQuestionsLeft(7), 3);
  assert.equal(freeQuestionsLeft(12), 0);
});
test("labels and messages", () => {
  assert.equal(creditLabel(1), "1 credit");
  assert.equal(creditLabel(3), "3 credits");
  assert.equal(outOfCreditsMessage("pack", 2), "You're out of credits. A review pack costs 3 credits and you have 2 credits.");
  assert.equal(outOfCreditsMessage("draft", -1), "You're out of credits. Drafting a document costs 1 credit and you have 0 credits.");
});
test("sign-in link only carries same-site paths", () => {
  assert.equal(signInPath("/guides/github"), "/signin?next=%2Fguides%2Fgithub");
  assert.equal(signInPath("https://evil.example"), "/signin?next=%2F");
});

// ---- 3. Simulation of the ledger rules ----
type Row = { user: string; kind: "grant" | "hold" | "settle" | "refund"; amount: number; reason: string; ref: string | null };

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
  grantSignup(user: string) {
    return this.insert({ user, kind: "grant", amount: SIGNUP_CREDITS, reason: "signup", ref: null });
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
  assert.equal(l.grantSignup(u), true);
  assert.equal(l.grantSignup(u), false, "second sign-up hook is a no-op");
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

console.log(`\n${passed} checks passed. Nothing was sent to a database.`);
