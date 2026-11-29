# OAuth Pilot plan: from take-home to product

Status: living plan. Last updated 2026-11-29 (after the end-to-end code and security review).

## Goal

The one-stop shop for getting an OAuth app live. A developer should be able to:
read an honest guide → start a project → let an agent do the paperwork and talk to the provider →
track approval to "any user can connect". And do all of that from their editor too.

## Decisions (made 2026-11-29)

| Topic | Decision |
|---|---|
| Identity | OAuth Pilot at `oauthpilot.hrudvibandla.com`, all Composio framing removed, 301 from the old hosts |
| Sign-in | Better Auth on the existing Neon DB: Google and email code live; GitHub set up later (basic profile scopes only) |
| Your own AI provider | Bring your own key (BYOK). Runs today: OpenAI, Anthropic (Claude), Groq. Saved but not yet used: Gemini, OpenRouter |
| Anonymous | Read every guide in full (keeps SEO, no cloaking). AI buttons stay visible but open sign-up |
| Credits | Any new account gets 5 credits once. Then: own AI provider = free, or credit packs / $19 Project pass (waitlist until Stripe) |
| Design | "Playful precision", kept simple: smart components in details and key sections; refs Raycast, Linear, Vercel/Geist, Stripe docs; light + dark following system; must not look like a generic AI-built site |
| Outreach | Drafts first (open pre-filled in Gmail/Outlook, no permissions). Gmail one-click send after Google verifies `gmail.send` |
| Agensi pricing | Decide later |

## Where we are (2026-11-29)

| Phase | Status |
|---|---|
| P0 Rebrand + SEO | Done (guide pages are rendered per request; ISR dropped because it cached 404s) |
| P1 Design + landing | Done (Hallmark console theme, pilot core brand, release notes at 1.1.0) |
| P2 Accounts, credits, key vault | Mostly done. Missing: checklist progress in the account, personal API tokens, Stripe, removing the global budget (in S) |
| S Security hardening | In progress (three PRs, see below) |
| P3 Engine v2 | Partial: OpenAI/Groq/Claude routing done. Time model, harness and actions not started |
| P4 to P6 | Not started |

Honest gap in the product today: every guide's headline wait is a single range written by the
model. Of the 110 library guides, 0 production waits are tested, 18 cite a source and 92 are
inferred or unverified. The engine work below fixes that before anything else is built on top.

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
    hour per user); never returned to the browser. A verified OpenAI, Anthropic (Claude, PR #48) or
    Groq key makes every AI action 0 credits and runs it on that key only (`withFallback(..., { byok })`),
    and those calls count $0 in our spend ledger. The review found one path that still used our
    OpenAI key (web-search research without an OpenAI key); S1 closes it. Gemini and OpenRouter are
    saved and verified, unused until P3. `/account`: balance, price table, keys, and self-serve account deletion
    (delete the user row; everything cascades). Without `KEY_VAULT_KEY`, BYOK is simply off.
- **Payments**: Stripe Checkout credit packs (e.g. $5 → 60 credits), webhook writes `purchase`
  rows. Subscription later if usage supports it. Needs: Stripe account (you).
- Remove the global $1.80 budget path. Keep per-user rate limits for abuse, not cost.

### S · Security hardening (in progress, from the 2026-11-29 review)
Full findings: `docs/SECURITY_REVIEW_2026-11.md`. Three PRs, built in parallel on separate files:
- **S1 AI spend and content safety**: MCP and Slack research need an account once accounts are
  live, no CORS `*`; the lifetime $1.80 cap becomes a rolling 30-day house budget that never blocks
  credit-paid or own-key users; own-key research never falls onto our OpenAI key; agent-written
  guides stay "pending review" (off `/guides`, sitemap and MCP search) until approved with
  `scripts/review-guide.ts`; tighter screening (no "assume OAuth"), brand-squatting check, links only
  to the provider's own domain; guide and profile text moved out of the system slot; chat history
  limits and a topic rule in every mode; fenced "Copy prompt"; key lookup errors no longer bill
  credits; chat and research stream fixes.
- **S2 Accounts and credits**: sign-up grant record that survives account deletion (one per email,
  disposable domains get none); append-only ledger trigger; refuse to run as the database owner in
  production; per-address limit on sign-in emails; recent sign-in required to delete an account;
  daily sweeper that refunds stuck credit holds (`CRON_SECRET`); a failing new key never replaces a
  working one; key-vault key rotation. Migration 0006 (owner approves before it runs).
- **S3 CI and docs**: GitHub Action running every offline check, docs brought up to date, dead code
  removed, release 1.2.0.
- Owner-side, optional: Vercel BotID on sign-in and AI routes, a Firewall rate rule on `/api/mcp`,
  Preview deployments on their own Neon branch and secrets.

### P3 · Engine v2: honest times, a real agent harness, an agent that finishes work
P3 is now three tracks. E1 needs nothing new and starts right after S. E2 and E3 ship with P4.

#### E1 · Time model: compute the wait, don't ask the model for it
Today `verdict.timeToProd` is one model-written range. Replace it with a computed estimate.
- **Break the wait into parts**, each with min / typical / max, an evidence label and sources:
  hands-on setup, domain or publisher verification, preparing the review artifacts, the provider's
  review queue, back-and-forth rounds (chance of a "changes requested" × time per round), security
  assessment (for example CASA for restricted Google scopes), partner or marketplace approval,
  and fixed calendar items (annual re-verification, quiet periods).
- **Compute, don't write**: `estimateWait(guide, { scopes, appType, audience })` adds the parts on
  the critical path (parallel parts take the longest, not the sum) and returns a typical and a
  "plan for" (p50 / p90) for two clocks: works for you, and any user can connect. Each split into
  your time vs. waiting time. The headline on every page is derived from this, so it can't
  disagree with the details. The model's job shrinks to extracting parts with citations.
- **Scope-aware**: the person picks the scopes or tier they need on the guide page and the wait
  recomputes live ("with `gmail.readonly` you add a security assessment: 6 to 12 more weeks").
- **Evidence ladder and decay**: observed outcomes > provider-stated review times > dated community
  reports (with a count) > inference. Weaker or older evidence widens the range instead of
  pretending to precision; the page says what the number is based on ("based on 4 reports from
  2026").
- **Calibration loop**: P4 projects record real submitted and approved dates; once a provider/tier
  has 3+ outcomes, the observed p50/p90 replaces the inferred parts. A "Tell us how long it took"
  form for signed-in users (moderated) collects outcomes before P4 exists.
- **Accuracy eval**: a set of ~20 providers with known real timelines (Google sensitive and
  restricted, Microsoft publisher verification, Slack Marketplace, Atlassian, Zoom, HubSpot,
  Salesforce AppExchange and others). Track the error of the typical estimate and how often reality
  lands inside the "plan for" range. A guide-schema change must not make this worse.
- **Backfill** all 110 guides into the parts model (research agents offline, human spot-check),
  and the freshness cron re-checks the provider pages that state review times.

#### E2 · Agent harness: the runtime every agent action goes through
- **Durable runs** on Vercel Workflow (or an equivalent step store in Neon if Hobby limits get in
  the way): each step is persisted, so runs survive refreshes, deploys and the function time limit,
  and can wait days for an approval or a provider's reply.
- **Typed tool registry**: every tool has a zod input/output schema and a risk class:
  read, draft, verify, act-in-provider-account, irreversible. The harness, not the model, enforces
  the class: irreversible and provider-account tools only run with an approval record made by the
  person's click, never with text from the model or a page it read.
- **Budgets per run**: steps, tool calls, tokens, dollars and wall time; the credit price is quoted
  and held before the run, and settled to what was used.
- **Approval checkpoints** as a first-class "waiting for you" state showing exactly what will
  happen (the email, the diff, the form values), with approve, edit or cancel.
- **Untrusted-content policy**: tool outputs and fetched pages are always fenced data, never
  instructions; injection red-team cases live in the eval set.
- **Action log** on the project timeline: every tool call, its inputs and outputs (secrets
  redacted), cost, and why the agent chose it.
- **Provider-neutral models** through `src/lib/ai.ts` (OpenAI, Claude, Groq, then Gemini and
  OpenRouter), same tools and budgets on every provider; one tested default per provider.
- **Evals and observability**: golden tasks per tool and end to end (research vs. human-verified
  guides, the E1 time eval, artifact quality rubric, injection set), run on demand with a cost
  cap; traces and a failure taxonomy per run.

#### E3 · The agent gets things done
"Done" means the agent checked the outcome, not that it drafted something. In order of value:
1. **Review pack as real files** per project: privacy policy and terms (also hosted at a public URL
   we serve), scope justifications, demo-video script and shot list, security questionnaire
   answers, consent-screen copy. Checked against the provider's review checklist.
2. **Config checker**: client ID and redirect URIs tested against the live authorize endpoint,
   privacy and homepage URLs reachable and matching, domain verification records present, scopes
   compared with the guide. Runs after every step the person does, so the agent confirms it worked.
3. **Guided console steps**: pre-filled console links where providers support them, one step at a
   time, each followed by a check from 2.
4. **Provider adapters that create or update the app** with the person's one-time consent: Slack
   (manifest API), GitHub (App manifest flow), Microsoft Entra (Graph app registration), then by
   search demand.
5. **Outreach**: picks the right support or review channel, drafts with full project context,
   opens it pre-filled (P6: sends from Gmail), schedules the follow-up from the provider's typical
   response time.
6. **Status tracking**: daily check of each project's state and the provider's review pages;
   nudges when a follow-up is due or a policy changed.
7. **Local (P5 plugin)**: drives the provider console in the person's own logged-in browser (they
   handle login and 2FA), writes the integration into their repo, runs a real localhost sign-in.
- **Success measures**: share of projects that reach "any user can connect", actual vs. estimated
  wait (feeds E1), tasks finished without the person editing the output.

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

Done: P0, P1, most of P2. Now: S (security) → E1 (time model) → E2 (harness) → P4 with E3 (projects
and actions) → Stripe → P5, P6 when Google approves.
E1 needs nothing new. E2 depends on P2 (keys and credits). E3 and P4 ship together on E2.
P5 depends on personal API tokens + P4.

## Risks

- Storing third-party API keys raises the security bar: security review is a merge gate for P2/P4.
- Model variance across 5 providers: keep a tested default per provider, and label others "experimental".
- Time estimates are the product's headline claim: no wait is shown more precisely than its evidence allows (E1).
- Agent actions in provider accounts: approval records come only from the person's click; red-team evals gate every new tool (E2).
- Vercel Hobby: daily-only cron and function time limits. Durable runs are designed around it.
- Design libraries: check each copied component's license before use (Magic UI MIT notices kept; no EasyUI components used).
