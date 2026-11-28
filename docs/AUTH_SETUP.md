# Sign-in setup (Google + GitHub)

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

This applies `migrations/0001_better_auth.sql`: four tables (`user`, `session`, `account`,
`verification`) and, if the `app_runtime` role exists, the grants it needs (select/insert/update on
`user`; select/insert/update/delete on `session`, `account`, `verification`). It is safe to re-run.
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

The database connection is the one the app already uses (`APP_DATABASE_URL`, falling back to
`DATABASE_URL`). Sign-in is off unless both a database URL and `BETTER_AUTH_SECRET` are set.

For local work, put the same names in `.env.local` with `BETTER_AUTH_URL=http://localhost:3000`
and the local GitHub app's values.

Redeploy after adding them.

## 5. Check it

1. Open `/signin`: both buttons show.
2. Continue with Google, approve, land back on the home page with your initial (or avatar) in the
   header. Open the menu, Sign out, and the header shows "Sign in" again.
3. Same with GitHub. Whether the same email on both providers joins one account follows Better
   Auth's default linking rules (verified emails only); check the `account` table after testing.
4. In Neon: `select "providerId", count(*) from account group by 1;`

## Notes

- Only social sign-in is enabled. No passwords are stored (`account.password` stays null).
- Provider tokens in `account` are encrypted at rest (`encryptOAuthTokens`, keyed off
  `BETTER_AUTH_SECRET`) and only grant basic profile and email access anyway.
- The CSP allows avatars from `lh3.googleusercontent.com` and `avatars.githubusercontent.com` only.
- Credits ("Signing up gives you 5 agent credits") are copy only in this slice.
