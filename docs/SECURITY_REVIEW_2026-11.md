# Security review: OAuth Pilot (November 2026)

Date: 2026-11-29. Scope: `main` after the OAuth Pilot relaunch (1.1.0) and the Claude provider
(PR #48): accounts (Better Auth, Google, GitHub and email code), the credit ledger, the key vault
for people's own AI provider keys, `/api/*`, the MCP server and the Slack app.

**Status: fix in progress.** The fixes are being made in parallel PRs and ship together as release
1.2.0. This file is updated as each one lands. Earlier reviews are kept as history:
[SECURITY_REVIEW.md](SECURITY_REVIEW.md) and [SECURITY_CHECK_2.md](SECURITY_CHECK_2.md).

## Findings and status

| # | Finding | Area | Status |
|---|---|---|---|
| 1 | Anonymous MCP research runs on our keys and draws on a shared lifetime spend cap, so anyone can use up the budget for everyone | MCP, spend | Fix in progress: a rolling 30-day house budget that only applies to anonymous use of our keys replaces the $1.80 lifetime cap |
| 2 | Guides the agent writes for new apps are published to the library without review | Content integrity | Fix in progress: new guides wait for review before they are listed |
| 3 | Credit farming: delete the account, sign up again, get the free credits again | Credits | Fix in progress |
| 4 | Research for a user with their own key still runs some steps on our OpenAI key | AI provider, spend | Fix in progress |
| 5 | The sign-in code limit is per IP only, so one address can be flooded from many networks | Auth | Fix in progress: per email address limit |
| 6 | Chat history can be forged by the client, and content can be injected into the system slot | Chat | Fix in progress |
| 7 | Links on hosts that serve user content are treated as trusted sources | Content integrity | Fix in progress |
| 8 | The database client falls back to the owner role when the runtime role is not set | Database | Fix in progress |
| 9 | An error looking up a saved key falls back to our key and charges credits | Credits, key vault | Fix in progress: the action stops and asks the person to try again, with no charge |
| 10 | Credit holds for actions that never finish are not released | Credits | Fix in progress: stale holds are returned automatically (scheduled job, `CRON_SECRET`) |
| 11 | A saved key's status can be stale after the provider revokes it | Key vault | Fix in progress |
| 12 | Account deletion does not ask the person to sign in again | Auth | Fix in progress |
| 13 | The key vault key cannot be rotated without losing every saved key | Key vault | Fix in progress: `KEY_VAULT_KEY_PREVIOUS` for decrypt during rotation |
| 14 | MCP errors are logged raw and can include request content | Logging | Fix in progress |
| 15 | The CSP allows `'unsafe-inline'` scripts and styles | Headers | Accepted for now: needed by Next.js bootstrap without nonces |

## Verified OK

- No SQL injection: every query uses bind parameters or tagged templates.
- No secrets in the repository or its history.
- `npm audit`: 0 vulnerabilities.
- Slack requests are checked with the signing secret (HMAC-SHA256, 5-minute window).
- SSRF protections hold: https and port 443 only, no IP literals or credentials, redirects
  re-checked per hop, and the connected address validated at the socket.
- The key vault uses AES-256-GCM with a fresh IV per save and the user id and provider as AAD.
- No XSS sinks: `dangerouslySetInnerHTML` is only used for our own constant scripts and styles,
  and for JSON-LD, which `jsonLdString` escapes (`<` becomes `<`).
- Strict headers: CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, a referrer policy and a
  permissions policy on every route.
