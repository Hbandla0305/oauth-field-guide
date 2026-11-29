"use server";

// Self-serve account deletion. Deletes the user row; the foreign keys cascade to sessions, linked
// Google or GitHub accounts (and their tokens), the credit ledger, saved API keys and key-attempt
// rows. Guides researched at the user's request are not linked to the account and stay published.
// Needs `grant delete on "user"` for app_runtime (migrations/0004_api_keys.sql).
import { neon } from "@neondatabase/serverless";
import { cookies } from "next/headers";
import { accountsLive, getSession } from "@/lib/auth";

export type DeleteResult = { ok: true } | { ok: false; error: string };

export async function deleteAccount(confirm: string): Promise<DeleteResult> {
  if (!accountsLive()) return { ok: false, error: "Accounts aren't switched on." };
  if (confirm !== "DELETE") return { ok: false, error: "Type DELETE to confirm." };
  const session = await getSession();
  if (!session) return { ok: false, error: "You're signed out already. Sign in again to delete your account." };
  const url = process.env.APP_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) return { ok: false, error: "Account deletion isn't available right now." };
  try {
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
