// Per-user request limits for cheap signed-in endpoints (/api/credits, /api/waitlist), counted in
// user_request (migrations/0006). Server only.
import { neon } from "@neondatabase/serverless";
import { appDatabaseUrl } from "./database-url";

export const USER_LIMITS = {
  "credits-read": 120, // the chat panel reads the balance each time a guide opens
  "waitlist-read": 60,
  "waitlist-join": 20,
} as const;
export type UserAction = keyof typeof USER_LIMITS;

// One transaction: a per-user advisory lock (namespace 7209), prune this user's rows older than a
// day, then record the request only while under the hourly limit. True when allowed. If the count
// can't be checked (no table yet, database hiccup), the request is allowed: these endpoints only
// read, or write one idempotent row, so failing open costs nothing.
export async function takeUserRequest(userId: string, action: UserAction): Promise<boolean> {
  try {
    const url = appDatabaseUrl();
    if (!url) return true;
    const db = neon(url);
    const [, , rows] = await db.transaction([
      db.query(`select pg_advisory_xact_lock(7209, hashtext($1::text))`, [userId]),
      db.query(`delete from user_request where user_id = $1 and created_at < now() - interval '1 day'`, [userId]),
      db.query(
        `with n as (select count(*)::int as n from user_request where user_id = $1::text and action = $2::text and created_at > now() - interval '1 hour')
insert into user_request (user_id, action) select $1::text, $2::text from n where n.n < $3::int returning 1 as ok`,
        [userId, action, USER_LIMITS[action]],
      ),
    ]);
    return rows.length > 0;
  } catch (e) {
    console.error("user request limit check failed", e instanceof Error ? e.message : "unknown error");
    return true;
  }
}

export const TOO_MANY_MESSAGE = "Too many requests. Try again in a few minutes.";
