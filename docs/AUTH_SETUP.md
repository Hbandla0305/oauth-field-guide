# Sign-in setup (Google, GitHub and email)

Sign-in uses [Better Auth](https://www.better-auth.com) with sessions stored in the existing Neon
database. Until the steps below are done the site keeps working exactly as before: the header shows
"Sign in", and `/signin` says sign-in isn't available. A provider whose client id or secret is
missing is simply not offered.

Production URL: `https://oauthpilot.hrudvibandla.com`. Local: `http://localhost:3000`.

## 1. Create the database tables

Run once, with the owner connection (`DATABASE_URL` in `.env.local`, the Neon integration's owner
string, not `app_runtime`):

```sh
npm run db:migrate-auth
```

This applies every file in `migrations/` in order: `0001_better_auth.sql` (tables `user`,
`session`, `account`, `verification`), `0002_auth_rate_limit.sql` (`rateLimit`, so sign-in rate
limits hold across serverless instances), `0003_credits.sql` (the credit ledger) and
`0004_api_keys.sql` (saved API keys `user_api_key`, the per-user key test limit
`user_api_key_attempt`, the `network_hash` column on `credit_ledger` for one sign-up grant per network
per day, and `delete` on `user` for self-serve account deletion) and `0005_waitlist.sql` (the
`waitlist` table behind the pricing page), plus the grants `app_runtime` needs. `0006` is pending: it
ships with the security fixes now in progress (see `docs/SECURITY_REVIEW_2026-11.md`) and will be
listed here once merged. Every file is safe to re-run. Apply 0004 before deploying code that includes it: the sign-up
grant writes `network_hash`.
Preview branches of the database need it too if previews should sign in.

`scripts/create-runtime-role.ts` grants the same rights, so re-running `npm run create-runtime-role`
later keeps sign-in working.

## 2. Google OAuth client

1. Google Cloud console, pick (or create) the project, then **APIs and services → OAuth consent
   screen**. User type External. App name OAuth Pilot, support email, app domain
   `oauthpilot.hrudvibandla.com`, authorised domain `hrudvibandla.com`, links to the privacy policy
   and terms. Scopes: only `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`. These are
   non-sensitive, so no Google verification review is needed. Publish the app (move it out of
   Testing) so anyone can sign in.
2. **Credentials → Create credentials → OAuth client ID**, type **Web application**.
   - Authorised JavaScript origins: `https://oauthpilot.hrudvibandla.com`, `http://localhost:3000`
   - Authorised redirect URIs:
     - `https://oauthpilot.hrudvibandla.com/api/auth/callback/google`
     - `http://localhost:3000/api/auth/callback/google`
3. Copy the client ID and secret.

## 3. GitHub OAuth app

GitHub allows one callback URL per OAuth app, so make two apps: one for production, one for local.

1. GitHub → Settings → Developer settings → **OAuth Apps → New OAuth App**.
   - Application name: OAuth Pilot
   - Homepage URL: `https://oauthpilot.hrudvibandla.com`
   - Authorization callback URL: `https://oauthpilot.hrudvibandla.com/api/auth/callback/github`
2. Generate a client secret, copy the client ID and secret.
3. Repeat for local development with homepage `http://localhost:3000` and callback
   `http://localhost:3000/api/auth/callback/github`. Put those values in `.env.local` only.

The app asks for `read:user` and `user:email` only (read-only profile and email).

## 3b. Email sign-in (Resend)

Email sign-in sends a 6-digit code (one use, 10 minutes, 5 guesses, stored hashed). It also signs
people up: a new address gets an account on its first code. It only appears once these are set.

1. In [Resend](https://resend.com), **Domains → Add domain**: `oauthpilot.hrudvibandla.com`.
2. Add the DNS records Resend shows (SPF/MX on a `send` subdomain, a DKIM `TXT`, and the
   suggested DMARC `TXT`) at GoDaddy under `hrudvibandla.com`, then press **Verify** in Resend.
3. **API keys → Create**, permission *Sending access*, domain `oauthpilot.hrudvibandla.com`.
4. Add to Vercel (Production) and `.env.local`:
   - `RESEND_API_KEY`: the key from step 3
   - `EMAIL_FROM`: `OAuth Pilot <hello@oauthpilot.hrudvibandla.com>` (any address on the verified domain)
   - `EMAIL_REPLY_TO`: the Gmail you made for the product, so replies reach a real inbox

Limits (per client, stored in `rateLimit`): 3 code emails per 10 minutes, 10 code checks per
10 minutes, 10 social sign-in starts a minute, 60 auth requests a minute overall.

## 4. Environment variables

Add in Vercel → Project → Settings → Environment Variables (Production; add to Preview too only if
previews should sign in, with `BETTER_AUTH_URL` set to that preview's URL):

| Variable | Value |
|---|---|
| `BETTER_AUTH_SECRET` | 32+ random bytes, e.g. `openssl rand -base64 32`. Signs session cookies; rotating it signs everyone out |
| `BETTER_AUTH_URL` | `https://oauthpilot.hrudvibandla.com` |
| `GOOGLE_CLIENT_ID` | from step 2 |
| `GOOGLE_CLIENT_SECRET` | from step 2 |
| `GITHUB_CLIENT_ID` | from step 3 (production app) |
| `GITHUB_CLIENT_SECRET` | from step 3 (production app) |
| `KEY_VAULT_KEY` | Optional. 32 random bytes, base64: `openssl rand -base64 32`. Encrypts the API keys people save on `/account` (AES-256-GCM). Without it, saving your own key is unavailable and nothing else changes. Rotating it makes every stored key unreadable: people have to save their keys again |

The database connection is the one the app already uses (`APP_DATABASE_URL`, falling back to
`DATABASE_URL`). Sign-in is off unless both a database URL and `BETTER_AUTH_SECRET` are set.

For local work, put the same names in `.env.local` with `BETTER_AUTH_URL=http://localhost:3000`
and the local GitHub app's values.

Redeploy after adding them.

## 5. Check it

1. Open `/signin`: the Google button, the GitHub button (if configured) and the email code form show.
2. Continue with Google, approve, land back on the home page with your initial (or avatar) in the
   header. Open the menu, Sign out, and the header shows "Sign in" again.
3. Same with GitHub. Whether the same email on both providers joins one account follows Better
   Auth's default linking rules (verified emails only); check the `account` table after testing.
4. In Neon: `select "providerId", count(*) from account group by 1;`

## Notes

- Sign-in is Google, GitHub (when configured) or a one-time email code (Better Auth `emailOTP`).
  No passwords are stored (`account.password` stays null).
- Provider tokens in `account` are encrypted at rest (`encryptOAuthTokens`, keyed off
  `BETTER_AUTH_SECRET`) and only grant basic profile and email access anyway.
- The CSP allows avatars from `lh3.googleusercontent.com` and `avatars.githubusercontent.com` only.
- Credits: 5 on sign-up, once per account and once per network per day (`src/lib/credits.ts`).
  Every AI action costs credits, or 0 on the user's own verified OpenAI, Anthropic (Claude) or Groq
  key. Gemini and OpenRouter keys can be saved but are not used to run anything yet.
- Account deletion on `/account` deletes the `user` row; sessions, accounts, ledger rows and saved
  keys cascade. It needs migration 0004 (or a re-run of `npm run create-runtime-role`) for the grant.
