// Sign-in with Better Auth, sessions stored in the existing Neon database (tables from
// migrations/0001_better_auth.sql). Built lazily on first use so `next build`, and every page that
// never touches auth, run fine without any auth env vars set. Server only.
import { Pool } from "@neondatabase/serverless";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { emailConfigured, sendEmail, signInCodeEmail } from "./email";
import { grantSignup } from "./credits";
import { hashIp } from "./db";
import { clientIp } from "./generation";
import { headers } from "next/headers";
import { SITE_URL } from "./site";

// Same pattern as src/lib/db.ts: the app runs as app_runtime, the owner URL is the fallback.
const dbUrl = () => process.env.APP_DATABASE_URL || process.env.DATABASE_URL;

export type ProviderId = "google" | "github";

// Email sign-in: a 6-digit code, one use, 10 minutes, at most 5 guesses, stored hashed.
const CODE_MINUTES = 10;
export function emailSignInEnabled(): boolean {
  return emailConfigured();
}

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

// Accounts are live once people can actually sign in: Better Auth is set up AND at least one sign-in
// method (a social provider or email codes) is on. Credits and the sign-in requirement for AI
// features key off this, not authConfigured(), so a secret set ahead of time changes nothing.
export function accountsLive(): boolean {
  return authConfigured() && (enabledProviders().length > 0 || emailSignInEnabled());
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

// The hashed network identifier of a sign-up (hashIp in ./db: salted SHA-256, IPv6 per /64), or
// null when the IP is unknown, in which case the grant is given since there is nothing to compare.
function networkOf(h: Headers | undefined): string | null {
  if (!h) return null;
  try {
    const ip = clientIp(h);
    return ip === "unknown" ? null : hashIp(ip);
  } catch {
    return null;
  }
}

function build() {
  const url = dbUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || SITE_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: new Pool({ connectionString: url, max: 5 }),
    // No passwords are ever stored: social sign-in, or a one-time code by email.
    emailAndPassword: { enabled: false },
    socialProviders: socialProviders(),
    // Sign-up grants the starting credits, once per account (the ledger's unique index makes a
    // repeat a no-op) and once per network per day (grantSignup in ./credits). Better Auth 1.7 passes
    // the endpoint context to this hook, so the headers of the request that created the user (the
    // OAuth callback, or the email-code sign-in) are here. The IP is hashed at once, exactly as for
    // the abuse limits, and never stored raw. A failure is logged and never blocks sign-up.
    databaseHooks: {
      user: {
        create: {
          after: async (user, context) => {
            try {
              await grantSignup(user.id, networkOf(context?.headers ?? context?.request?.headers));
            } catch (e) {
              console.error("signup credit grant failed", { userId: user.id, error: e instanceof Error ? e.message : e });
            }
          },
        },
      },
    },
    // Provider tokens are stored encrypted (keyed off BETTER_AUTH_SECRET), not in plain text.
    account: { encryptOAuthTokens: true },
    // Counts live in the database: on serverless, in-memory limits reset per instance and barely
    // apply. Code requests and code guesses get their own tight limits (email bombing, guessing).
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/email-otp/send-verification-otp": { window: 600, max: 3 },
        "/sign-in/email-otp": { window: 600, max: 10 },
        "/sign-in/social": { window: 60, max: 10 },
      },
    },
    plugins: [
      ...(emailSignInEnabled()
        ? [
            emailOTP({
              otpLength: 6,
              expiresIn: CODE_MINUTES * 60,
              allowedAttempts: 5,
              storeOTP: "hashed",
              async sendVerificationOTP({ email, otp, type }) {
                if (type !== "sign-in") return; // only sign-in codes are used here
                await sendEmail({ to: email, ...signInCodeEmail(otp, CODE_MINUTES) });
              },
            }),
          ]
        : []),
      // Lets server actions set the session cookie. Must stay the last plugin.
      nextCookies(),
    ],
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
