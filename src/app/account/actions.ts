"use server";

// Self-serve account deletion. Deletes the user row; the foreign keys cascade to sessions, linked
// Google or GitHub accounts (and their tokens), the credit ledger, saved API keys and key-attempt
// rows. Guides researched at the user's request are not linked to the account and stay published.
// Needs `grant delete on "user"` for app_runtime (migrations/0004_api_keys.sql).
//
// Deleting needs a recent sign-in (within RECENT_SIGN_IN_MINUTES), so a session left open on a
// shared computer, or a stolen cookie, can't delete the account. Before the delete, the address is
// recorded in signup_grant (if it had the sign-up credits), so signing up again earns none.
import { neon } from "@neondatabase/serverless";
import { cookies } from "next/headers";
import { accountsLive, getSession } from "@/lib/auth";
import { rememberSignupGrant } from "@/lib/credits";
import { appDatabaseUrl } from "@/lib/database-url";

export type DeleteResult = { ok: true } | { ok: false; error: string; reauth?: boolean };

const RECENT_SIGN_IN_MINUTES = 15;

function signedInRecently(createdAt: Date | string, now = Date.now()): boolean {
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && now - t <= RECENT_SIGN_IN_MINUTES * 60_000;
}

export async function deleteAccount(confirm: string): Promise<DeleteResult> {
  if (!accountsLive()) return { ok: false, error: "Accounts aren't switched on." };
  if (confirm !== "DELETE") return { ok: false, error: "Type DELETE to confirm." };
  const session = await getSession();
  if (!session) return { ok: false, error: "You're signed out already. Sign in again to delete your account." };
  if (!signedInRecently(session.session.createdAt)) {
    return { ok: false, reauth: true, error: `To delete your account, sign in again first. You need to have signed in within the last ${RECENT_SIGN_IN_MINUTES} minutes.` };
  }
  const url = appDatabaseUrl();
  if (!url) return { ok: false, error: "Account deletion isn't available right now." };
  try {
    // Never blocks the deletion itself.
    await rememberSignupGrant(session.user.id, session.user.email).catch((e) => console.error("remembering the sign-up grant failed", e instanceof Error ? e.message : "unknown error"));
    await neon(url).query(`delete from "user" where id = $1`, [session.user.id]);
  } catch (e) {
    console.error("account deletion failed", { userId: session.user.id, error: e instanceof Error ? e.message : "unknown error" });
    return { ok: false, error: "Your account couldn't be deleted. Try again, or email us and we'll do it." };
  }
  // The session row went with the user; clear Better Auth's cookies too so the browser is signed out.
  const jar = await cookies();
  for (const c of jar.getAll()) {
    // A __Secure- cookie can only be overwritten by a Secure Set-Cookie, so set it expired explicitly.
    if (/^(__Secure-)?better-auth\./.test(c.name)) jar.set(c.name, "", { maxAge: 0, path: "/", httpOnly: true, sameSite: "lax", secure: c.name.startsWith("__Secure-") });
  }
  return { ok: true };
}
