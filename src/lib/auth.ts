// Sign-in with Better Auth, sessions stored in the existing Neon database (tables from
// migrations/0001_better_auth.sql). Built lazily on first use so `next build`, and every page that
// never touches auth, run fine without any auth env vars set. Server only.
import { Pool } from "@neondatabase/serverless";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { SITE_URL } from "./site";

// Same pattern as src/lib/db.ts: the app runs as app_runtime, the owner URL is the fallback.
const dbUrl = () => process.env.APP_DATABASE_URL || process.env.DATABASE_URL;

export type ProviderId = "google" | "github";

// A provider is offered only when both its client id and secret are set.
export function enabledProviders(): ProviderId[] {
  const out: ProviderId[] = [];
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) out.push("google");
  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) out.push("github");
  return out;
}

export function authConfigured(): boolean {
  return Boolean(dbUrl() && process.env.BETTER_AUTH_SECRET);
}

function socialProviders(): NonNullable<BetterAuthOptions["socialProviders"]> {
  const enabled = enabledProviders();
  // Basic profile and email only. These match Better Auth's defaults; pinned so they stay put.
  return {
    ...(enabled.includes("google") && {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        scope: ["openid", "email", "profile"],
        disableDefaultScope: true,
      },
    }),
    ...(enabled.includes("github") && {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
        scope: ["read:user", "user:email"],
        disableDefaultScope: true,
      },
    }),
  };
}

function build() {
  const url = dbUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || SITE_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: new Pool({ connectionString: url, max: 5 }),
    // Social sign-in only: no passwords are ever stored.
    emailAndPassword: { enabled: false },
    socialProviders: socialProviders(),
    // Provider tokens are stored encrypted (keyed off BETTER_AUTH_SECRET), not in plain text.
    account: { encryptOAuthTokens: true },
    // Lets server actions set the session cookie. Must stay the last plugin.
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof build> | undefined;

export function getAuth() {
  instance ??= build();
  return instance;
}

export type Session = NonNullable<Awaited<ReturnType<ReturnType<typeof build>["api"]["getSession"]>>>;

// The signed-in person for this request, or null. Never throws: missing config or a database
// hiccup reads as signed out.
export async function getSession(): Promise<Session | null> {
  if (!authConfigured()) return null;
  try {
    return await getAuth().api.getSession({ headers: await headers() });
  } catch (e) {
    console.error("getSession failed:", e instanceof Error ? e.message : e);
    return null;
  }
}
