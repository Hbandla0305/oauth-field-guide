# Project pass: product and enforcement spec

Status: draft for owner sign-off · 2026-11-29 · builds on P4 (projects workspace) and payments

## The model (decided 2026-11-29)

1. **Guides are free** for everyone, no account.
2. **Credits are the meter**: 5 on sign-in (once per account), small one-time **top-up packs** after that.
   Question 1, draft 1, review pack 3, research a new app 3.
3. **Your own API key is free**: once a key passes a test call, AI actions cost no credits.
4. **The project pass is the product**: a one-time purchase that takes **one app through one
   provider's approval**, from setup to "any user can connect", with our AI included.
   **Price (decided): $19, one flat price for every provider.** No per-difficulty tiers.
5. **Credit packs (decided)**: 50 credits $5; 120 credits $10 (save 17%); 300 credits $20
   (save 33%); 1,000 credits $50 (save 50%). Credits never expire.

Checkout isn't built yet: `/pricing` is live with "Join the waitlist" on the pass and every pack
(`migrations/0005_waitlist.sql`, `POST /api/waitlist`). See docs/PRICING.md.

The pass sells an outcome, so it must not be usable as a cheap, unlimited AI subscription or be
shared across apps, people or providers. Every rule below exists to close a specific workaround.

## What a pass is

A pass is bound to exactly one **project** = one buyer account × one provider × one app.

| Bound to | How it's fixed | When it locks |
|---|---|---|
| Buyer account | The account that paid | At purchase, never changes |
| Provider | Chosen at checkout (e.g. Google) | At purchase, never changes |
| App identity | App name + primary domain (the homepage/privacy domain) | **48 hours after purchase, or the first generated document, whichever is first** |
| OAuth client | The provider client ID the user registers in the project | First successful config check; one change allowed (people do recreate clients) |

**Valid for:** the provider's own worst-case wait plus buffer:
`max(30 days, guide.timeToProd.hours.max × 1.5)`, capped at 180 days. Google restricted
(6 to 10 weeks) gets 105 days; GitHub (same day) gets 30. Shown at checkout as a date. On the
pricing page this reads: "Valid for the provider's own review window, up to 180 days".

**After expiry** the project stays readable forever (documents, history, exports). AI actions,
outreach and monitoring stop; the project can be extended once with a smaller **extension pass**
if the provider review is still open.

## What it includes

| Included | Fair-use cap per pass | Why there's a cap |
|---|---|---|
| Agent actions on our AI, scoped to this provider and app: questions, drafts, review pack, config checks, re-research of this provider's guide | **AI spend ceiling** per pass by tier (see below), plus at most 40 actions per day | Bounds our cost; stops bulk generation |
| Documents: privacy policy, terms, scope justifications, demo script, review pack, consent-screen copy | Unlimited revisions within the spend ceiling | They're the outcome |
| Hosted privacy and terms pages for this app | Stay live **12 months after expiry**; export any time | Providers re-check these URLs; pulling them would break a verified app |
| Status tracking, follow-up reminders, provider policy monitoring for this provider | For the pass duration | Ongoing cost |
| Outreach drafts to the provider (and, after P6, sending from the user's Gmail) | 20 messages per pass, max 3 a day | Anti-spam, and protects our Google verification |
| Provider API actions (Slack manifests, GitHub App manifests, Microsoft Graph registration) | For this app only | One app per pass |

**Not included:** researching other apps, any work for a different provider or app, general
chat unrelated to OAuth setup, team seats (Team plan, later).

### AI spend ceiling (our cost, not shown to users)

The price is a flat $19 for every provider. The spend ceiling can still differ by provider tier
(guide `verdict.difficulty`), since a gated review needs more drafting rounds than a trivial one:

| Tier | Pass price | Spend ceiling (our AI cost) |
|---|---|---|
| Trivial | $19 | [CEILING] |
| Moderate | $19 | [CEILING] |
| Hard | $19 | [CEILING] |
| Gated | $19 | [CEILING] |

Rule of thumb: ceiling ≤ 15% of price, so at most about $2.85 per pass. At today's costs (about
$0.02 a draft, $0.05 to $0.15 a research run) that is still 20+ heavy actions, well beyond a real
approval.

## Workarounds and the controls that close them

| # | Workaround | Control | Enforced in |
|---|---|---|---|
| 1 | Use the pass's AI for other providers or apps | Every AI call made under a pass carries `project_id`; the server builds the context from that project's provider guide and app profile only. Requests for another provider's guide fall back to credits | `/api/chat`, `/api/generate`, agent tools |
| 2 | Use it as a general chatbot ("ignore the guide, write my essay") | Instructions confine the assistant to this project; a cheap topic check (Groq, cheap tier) refuses off-topic requests before the expensive call; output caps per task | Chat route, prompts |
| 3 | Swap the app after buying (agency reuses one pass for many clients) | App identity locks at 48h or first document; documents embed the locked app name and domain; changing the domain after lock needs support | Project model, document generator |
| 4 | Register several OAuth clients/apps under one project | One client ID, one change allowed; config checks only against that client | Config checker |
| 5 | Never mark approved, keep the pass alive forever | Fixed expiry date from the provider's own timeline; one paid extension | Pass record `expires_at` |
| 6 | Share one account across a team | Pass is per account; concurrent sessions from many distant IPs flagged; Team plan for real teams | Session review (soft), Terms |
| 7 | Buy, generate everything in an hour, refund | Refund only within 24h **and** before the app identity locks; after that, no refund (stated at checkout) | Stripe webhook + refund policy |
| 8 | Bulk-generate to resell documents | 40 actions/day, spend ceiling, documents watermarked with the locked app name/domain | Rate limiter, ledger |
| 9 | Use the hosted privacy page as free permanent hosting | Hosted only for the project's own app, 12 months after expiry, then a notice with the export | Hosted pages route |
| 10 | Use outreach to spam provider support | 20 messages per pass, 3 per day, recipients only from the provider's own support channels in the guide | Outreach tool |
| 11 | Your-own-key users skip the pass and still get the workspace | Your own key covers **AI cost only**. Projects, hosted pages, reminders, monitoring and provider API actions need a pass (they cost us beyond tokens) | Feature gates |
| 12 | Farm free credits with throwaway emails instead of buying | 5 credits once per account; one grant per network per day; credits never stack with a pass | Sign-up hook, rate limits |
| 13 | Chargeback after use | Stripe Radar; usage log as evidence; pass frozen during a dispute | Stripe webhook |
| 14 | Buy a pass for one provider and point it at another | The provider is fixed at checkout (one flat price, so there is no cheaper tier to game) | Checkout |

## How it fits with credits and your own key

| Situation | What pays for an AI action |
|---|---|
| Action inside an active pass, in scope | The pass (counts against its spend ceiling) |
| Action outside any pass, user has a verified own key | Their key (0 credits) |
| Action outside any pass, no own key | Credits |
| Pass spend ceiling reached | Their own key if set, otherwise credits; the project shows "fair-use limit reached" |
| Pass expired | Same as no pass; the project stays readable |

## Data model (P4 + payments)

- `project` (id, user_id, provider_slug, app_name, app_domain, client_id, client_id_changes,
  identity_locked_at, status, created_at)
- `project_pass` (id, project_id, tier, price_paid, currency, stripe_payment_id, starts_at,
  expires_at, spend_ceiling_usd, spend_used_usd, actions_today, refunded_at, disputed_at)
- `pass_usage` (append-only: pass_id, action, cost_usd, ref, created_at), mirrors the credit ledger
  pattern (advisory lock per pass, hold → settle → refund)
- Hosted pages: `project_document` (project_id, kind, version, body, published_url, created_at)

## Open decisions for the owner

1. ~~Pass prices~~: decided, $19 flat per provider approval.
2. ~~Top-up packs and expiry~~: decided, four packs ($5 / $10 / $20 / $50), credits never expire.
3. Spend ceilings per tier (above).
4. Duration formula (above) and the extension pass price.
5. Refund window (24h before identity lock is proposed).
6. Whether a pass includes 1 human review of the submission (a premium add-on later?).

## Build order

1. P2 finishes (accounts, credits, your own key): in progress.
2. P4 projects workspace with the `project` model, identity lock, hosted pages, outreach caps.
3. Payments: Stripe Checkout for passes and top-ups, webhooks, refunds, disputes.
4. Pass enforcement: scope checks, spend ceiling, daily caps, expiry, then replace the pricing
   page's "Join the waitlist" buttons with checkout.
