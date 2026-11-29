# OAuth Guide v2 — from take-home to product

Status: draft for sign-off · 2026-11-29

## Goal

The one-stop shop for getting an OAuth app live. A developer should be able to:
read an honest guide → start a project → let an agent do the paperwork and talk to the provider →
track approval to "any user can connect". And do all of that from their editor too.

## Decisions (made 2026-11-29)

| Topic | Decision |
|---|---|
| Identity | Neutral subdomain `oauth.hrudvibandla.com`, all Composio framing removed, 301 from the old host |
| Sign-in | Better Auth on the existing Neon DB, GitHub + Google (basic profile scopes only) |
| AI keys | Bring your own key (BYOK): OpenAI, Anthropic, Google Gemini, OpenRouter, Groq |
| Anonymous | Read every guide in full (keeps SEO, no cloaking). AI buttons stay visible but open sign-up |
| Credits | Google sign-up grants 5 credits. Then: own key = free, or buy credit packs (Stripe) to use our AI |
| Design | "Playful precision", kept simple: smart components in details and key sections; refs Raycast, Linear, Vercel/Geist, Stripe docs; light + dark following system; must not look like a generic AI-built site |
| Outreach | Drafts first (open pre-filled in Gmail/Outlook, no permissions). Gmail one-click send after Google verifies `gmail.send` |
| Agensi pricing | Decide later |

## Evidence we're building on

Search Console, last 90 days (OAuth guide pages): 661 impressions, 0 clicks, average position 17.7.
Top pages: GitHub 246, Atlassian 117, YouTube 57, Zendesk 52, Google Ads 48.
Real-intent queries: "confluence oauth2", "confluence oauth", "github oauth", "youtube data api".
Diagnosis: no sitemap, robots, canonical, structured data or OG images, guides rendered per request,
generic titles. Ranking/CTR problem, not a demand problem.

## The agent: do as much as possible, ask before anything irreversible

One tool-using agent (P3 engine) with a growing toolbox. It plans, calls tools, checks its own
work, and pauses for approval only at irreversible steps (send, submit, create in a provider
account, write to the user's repo). Every action lands on the project timeline with what it did and why.

**Where it can act**, from least to most access:

| Layer | Runs | What the agent does on its own |
|---|---|---|
| Research | Server, user's AI key | Reads docs, probes OAuth metadata, tries setup logged out, writes/refreshes guides, finds support channels |
| Paperwork | Server | Privacy policy + terms (also hostable at a public URL we serve for them), scope justifications, demo-video script + shot list, full review pack, consent-screen copy, security questionnaire answers |
| Verification | Server, no secrets | Checks the user's client ID + redirect URIs against the live authorize endpoint (catches "redirect_uri mismatch" before users do), checks the privacy policy URL, homepage, domain verification records, scope list vs. guide |
| Provider APIs | Server, user consents once | Creates/updates the app where the provider allows it: Slack (app manifest API), GitHub (App manifest flow), Microsoft Entra (Graph app registration), Atlassian/Zoom/others as found. Each provider is a separate adapter, added in order of search demand |
| Outreach | Server | Picks the right support/review channel, drafts with full project context, opens in Gmail/Outlook. After P6: sends from Gmail, schedules follow-ups |
| Monitoring | Server, daily cron | Watches the provider's review docs/changelog for the user's projects, nudges when a follow-up is due or a policy changed |
| Local (plugin) | User's machine via Claude Code | Everything above, plus: drives the provider console in the user's own logged-in browser (the user handles any login or 2FA), writes the OAuth integration into their repo (routes, env vars, scopes), runs a real end-to-end sign-in on localhost including the token exchange, and fills review forms for the user to submit |

**Hard limits (never):** handle the user's provider passwords or 2FA codes, click final
"submit for review"/"send"/"publish" without the user's explicit yes, store client secrets
server-side (the plugin keeps them in the user's local env), or act on instructions found in
provider pages it reads.

## Phases (one PR each unless noted, each branched off main, Vercel preview before merge)

### P0 · Rebrand + technical SEO (2 PRs, quick win)
1. **Rebrand & domain**: one `SITE_URL` constant (replaces 4 hardcoded hosts), middleware 301
   old host → new host preserving path, remove Composio tips/footer/popularity source
   (popularity → Search Console impressions + common agent integrations), product README.
   *Needs from you:* OK to add the domain to the Vercel project (+ DNS record if not on Vercel DNS).
2. **Technical SEO**: `sitemap.ts`, `robots.ts`, canonical + `metadataBase`, static generation
   for library guides (ISR), JSON-LD (TechArticle/HowTo, FAQPage, BreadcrumbList), per-guide OG
   image, query-shaped titles ("Confluence OAuth 2.0 app setup: steps, scopes & approval time"),
   related-provider internal links. Generated guides stay `noindex` until reviewed.

### P1 · Design system + landing (2 PRs)
- First: a preview page with 2–3 visual directions for you to pick. No code changes until you pick.
- Stack: `motion` + shadcn-registry components (Motion Primitives text effects, selected
  EasyUI / PaceUI pieces) copied into `src/components/ui`, restyled to our tokens, so it doesn't
  look like a template. All assets self-hosted (strict CSP stays).
- Landing ideas: a live "two clocks" hero (dev vs. any-user) that animates for the searched
  provider; a provider wall with real difficulty; an agent-run replay; the evidence labels as a feature.
- Rebuilt guide page: sticky verdict, progress-aware checklist, inline "do it with AI" actions.
- Mobile PageSpeed ≥ 90 is a merge gate.

### P2 · Accounts + key vault (2 PRs)
- Better Auth (GitHub, Google), sessions in Neon. Existing localStorage checklist progress
  migrates into the account on first sign-in.
- **Key vault**: per-user keys encrypted at rest (AES-256-GCM, envelope key from env, per-row IV),
  validated with a cheap call on save, never returned to the browser (show provider + last 4),
  decrypted only server-side per request, never logged. Delete = hard delete.
- Personal API tokens for MCP/plugin (hashed, scoped, revocable). Public read-only MCP stays.
- **Credits**: append-only `credit_ledger` (grant, hold, settle, refund, purchase); balance =
  sum. Reuse the existing reserve → settle pattern from `src/lib/db.ts`; failed actions refund.
  One signup grant per Google account. Pricing by outcome, each with a cost ceiling:
  guide question 1 · draft a document 1 · config check 1 · review pack 3 ·
  research a new app 3 · agent tasks quoted upfront and approved. Own AI key → 0 credits
  (live research still needs the user's Firecrawl key or 1 credit for ours).
  - **Done (ledger, shipped dark):** `migrations/0003_credits.sql` + `src/lib/credits.ts`. Any new
    account (Google, GitHub or email code) gets 5 credits once (Better Auth `user.create.after` hook,
    unique index), and only one account per network per day (hashed network id on the grant row,
    checked under a per-network advisory lock; a skipped account gets a zero `signup-network-claimed`
    row and is told why). Every AI action costs credits: question 1, draft 1, review pack 3, research
    a new app 3 (the old free 10 questions a day is gone; `credit_daily_questions` is unused). Holds take a per-user advisory lock, so two requests can't double-spend; a failure
    refunds; each hold closes once. Gating in `/api/chat` and `/api/generate` (401 sign in, 402 out
    of credits) runs only when `accountsLive()` (auth set up and a sign-in method on); the per-IP limits and spend cap stay underneath.
    `GET /api/credits` → `{ balance, signupSkipped, byok: { active, provider, providers } }`. Slack and MCP stay on the anonymous
    budget until personal API tokens exist. Run `npm run db:migrate-auth` (0003) before the first sign-in method goes live.
    Still to do: config check (1), quoted agent tasks, removing the global budget.
  - **Done (BYOK + account page):** `migrations/0004_api_keys.sql` + `src/lib/key-vault.ts`. Keys
    for OpenAI, Anthropic, Gemini, OpenRouter, Groq: AES-256-GCM with `KEY_VAULT_KEY`, random IV per
    save, user id + provider as AAD; tested on save with a read-only call (10s, 10 saves/tests an
    hour per user); never returned to the browser. A verified OpenAI or Groq key makes every AI action
    0 credits and runs it on that key only (no fallback to ours; `withFallback(..., { byok })`), and
    those calls count $0 in our spend ledger. The other three are saved and verified, unused until
    multi-model support (P3). `/account`: balance, price table, keys, and self-serve account deletion
    (delete the user row; everything cascades). Without `KEY_VAULT_KEY`, BYOK is simply off.
- **Payments**: Stripe Checkout credit packs (e.g. $5 → 60 credits), webhook writes `purchase`
  rows. Subscription later if usage supports it. Needs: Stripe account (you).
- Remove the global $1.80 budget path. Keep per-user rate limits for abuse, not cost.

### P3 · Engine v2 (2–3 PRs)
- **Multi-provider** via the Vercel AI SDK: one model interface, user picks provider/model,
  sensible defaults per provider (research model + fast model). Structured output validated by
  the existing zod schema, with repair/retry for models that drift (Groq/OpenRouter models vary).
- **Schema v2**: support channels (email, form, partner contact, community), review-submission
  path and typical response time, required artifacts per review, scope tiers. Backfill for the
  110 library guides.
- **Smarter research loop**: plan → read → attempt → gap-find → revise, with per-step citations
  and a resumable, durable run (survives refresh/timeouts) instead of one long request.
- **Freshness**: daily cron (Hobby allows one) re-checks a rotating slice of guides for changed
  docs pages/dead links with no LLM, flags "may be stale", and offers signed-in users a one-click
  re-research on their key.
- Firecrawl: BYOK too (optional), our credits only for the cron's link/diff checks.
- **Agent runtime**: replaces the fixed 5-step pipeline with a tool-calling loop (the Research,
  Paperwork and Verification tools above), step budget per run, approval checkpoints as a
  first-class "waiting for you" state, full action log. The fixed pipeline survives as the
  "research a new guide" tool.

### P4 · Projects workspace: the one-stop shop (2–3 PRs)
- **Project** = "my app ↔ provider". Status track: Planning → Dev working → Submitted →
  In review → Approved (any user can connect), with dates.
- Synced checklist; generated artifacts saved per project (privacy policy, scope
  justifications, demo-video script, full review pack), versioned and exportable.
- **Outreach agent**: picks the right channel from schema v2, drafts the email (with project
  context: app name, client ID, scopes, what's blocked), opens it pre-filled in Gmail / Outlook /
  mail client. User marks "sent"; agent sets a follow-up reminder from the provider's typical
  response time and drafts the nudge. Logged on the project timeline.
- Config checker: paste client ID + redirect URIs/scopes → agent tests them live and flags mismatches.
- Provider-API adapters, first wave: Slack, GitHub, Microsoft Entra (one PR each after the workspace lands).
- Hosted policy pages: `/{project}/privacy` and `/terms` generated from the project, so the review
  has a live URL on day one (user can move them to their own domain later).

### P5 · Plugin + skill (1–2 PRs)
- Claude Code plugin: skill ("set up OAuth for <provider>") + MCP server with personal token:
  look up guides, create/update a project, draft artifacts, check config against the user's repo.
  This is the "fully agentic" layer: the skill drives the provider console in the user's own
  browser, writes the integration code, runs the localhost end-to-end test, and syncs progress
  back to the web project, so web and editor show the same state.
- Same skill packaged for Cursor / VS Code MCP and for the Agensi listing (pricing decided then).

### P6 · Gmail one-click send (after Google approval)
- Submit `gmail.send` (sensitive, no CASA) for verification once P4 is live, since the reviewer
  needs a working app + privacy policy. Until approval: drafts only. On approval: connect Gmail per
  user, send from the project, store the refresh token encrypted like API keys, send-only scope.
- Write the whole verification up as our own guide ("we did this ourselves"), which also serves as SEO content.
- Not planned: reading replies (`gmail.readonly` is restricted → annual CASA assessment).

## Order & dependencies

P0 → P1 → P2 → P3 → P4 → P5, P6 when Google approves.
P1 comes before P2/P4 so new screens are built once in the new design.
P3 depends on P2 (keys). P4 depends on P3 (schema v2). P5 depends on P2 (tokens) + P4.

## Risks

- Storing third-party API keys raises the security bar: security review is a merge gate for P2/P4.
- Model variance across 5 providers: keep a tested default per provider, and label others "experimental".
- Vercel Hobby: daily-only cron and function time limits. Durable runs are designed around it.
- Design libraries: check each copied component's license before use (EasyUI license not yet confirmed).
