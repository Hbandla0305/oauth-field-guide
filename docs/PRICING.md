# Pricing

The pricing page at `/pricing` is **live and indexable**, linked from the header (Product menu and
a direct "Pricing" link), the footer, the home page's pricing teaser and the sitemap.

Everything it shows comes from one config file, `src/app/pricing/config.ts`: `PLANS`,
`CREDIT_PACKS`, `TEAM`, `CREDIT_PRICES` and `FAQ`. The home page's pricing teaser reads the same
`PLANS`, and `POST /api/waitlist` validates plan ids against it, so the three can't disagree.

## The model

1. **Guides are free.** Every guide, on the website, in editors (MCP) and in Slack, with no account.
2. **5 trial credits on sign-in** (email, Google or GitHub). Credits pay for AI actions on our keys.
3. **Your own key is free.** With a working OpenAI, Anthropic (Claude) or Groq key, AI actions cost
   0 credits once a test call passes. Claude Opus 5.5 writes guides, drafts and review packs and
   Claude Haiku 5.5 does quick checks. Gemini and OpenRouter keys can be saved and tested but are not
   used to run the agent yet.
4. **Project pass** is the main product: **$19, one flat price per provider approval**, with our AI
   included. Valid for the provider's own review window, up to 180 days (docs/PROJECT_PASS.md).
5. **Credit packs** are one-time top-ups with volume discounts. **Credits never expire.**

| Pack | Price | Per credit | Saving |
|---|---|---|---|
| 50 credits | $5 | $0.100 | base |
| 120 credits | $10 | $0.083 | 17% |
| 300 credits | $20 | $0.067 | 33% |
| 1,000 credits | $50 | $0.050 | 50% |

The per-credit price and the saving are computed from credits and price (`perCredit`,
`savingPercent` in the config), against the 50-credit pack.

Credit prices per action:

| Action | Credits | With your own key |
|---|---|---|
| Ask a question | 1 | 0 |
| Draft (scope justification, policy section, reviewer reply) | 1 | 0 |
| Review pack | 3 | 0 |
| Research a new app | 3 | 0 |

## Plans in the config

| Plan | `enabled` | Price | Billing | Whose AI | Button |
|---|---|---|---|---|---|
| Free | on | 5 credits on sign-in | free | ours, paid with credits | Sign in to get 5 credits |
| Your own key | on | $0, 0 credits per action | free | the user's key | Add your API key |
| Project pass | on | $19 per provider approval | one-time | ours, no credits | Join the waitlist |
| Credit packs (4) | always shown | $5 / $10 / $20 / $50 | one-time | ours, paid with credits | Join the waitlist (each) |
| Lifetime | **off** | not set | one-time | **the buyer's own key only** | |
| Pro | **off** | not set | monthly | ours, no credits | |
| Team (line below the plans) | on | none, "Talk to us" (mailto) | | | |

The "What you pay, and how often" section is derived from the enabled plans plus the credit packs,
so it can't disagree with the grid. With Pro off it says there is no subscription and no annual plan.

## Waitlist (no checkout yet)

Paid options have no checkout. Their button is **Join the waitlist**:

- **Signed out:** the button links to `/signin?next=/pricing&intent=waitlist-<plan>`.
- **Signed in:** one click sends `POST /api/waitlist { plan }`. The button shows
  "You're on the waitlist for <plan>" only after the server confirms the row exists. Joining twice
  is a no-op. On load, `GET /api/waitlist` returns the plans the user already joined.
- **Table missing** (migration not applied) or no database: the API answers 503 and the button
  says "Waitlist isn't open yet".

Plan ids: `project-pass`, `credits-50`, `credits-120`, `credits-300`, `credits-1000`
(`WAITLIST_PLANS` in the config). Table: `waitlist` in `migrations/0005_waitlist.sql`
(`user_id`, `plan`, `created_at`, unique per user and plan; cascades on account deletion). The
runtime role gets select and insert only. The privacy policy lists it.

To apply: `npm run db:migrate-auth` with the owner connection (idempotent), or re-run
`npm run create-runtime-role`, which also grants on `waitlist` once the table exists.

To read sign-ups: `select plan, count(*) from waitlist group by plan;` as the owner.

## One-time options vs monthly

| | Project pass | Credit packs | Lifetime (off) | Pro monthly (off) |
|---|---|---|---|---|
| Pays | $19 once per provider approval | once per pack | once | every month |
| AI on | our keys | our keys (credits) | buyer's key only | our keys |
| Our cost after payment | bounded by one approval's scope and its window (≤ 180 days) | bounded by the credits sold | none for AI | covered each month |
| Fits | a team shipping one integration | a few questions or drafts | heavy users with their own key | many approvals at once |
| Risk for us | scope creep inside one pass | low | low | churn, cancel handling |

**Owner note:** a lifetime plan on **our** AI provider is not offered. AI and Firecrawl costs continue
for as long as someone uses the product, but a one-time payment stops. That's why Lifetime is
defined as "your own API key only" and why the Project pass is limited to one provider, one app and
the provider's review window.

## Still open

1. **Stripe products to create** (when checkout is built; nothing is wired today):
   - Project pass: one Product, one one-time Price of $19.
   - Credit packs: four one-time Prices ($5, $10, $20, $50); the webhook writes a `purchase` row to
     the credit ledger.
   - Lifetime / Pro only if they are switched on.
2. **When checkout opens:** replace `{ kind: "waitlist" }` actions with checkout links, and email
   the people on the waitlist (the table holds account ids; join to `"user"` for the address).
3. **Team:** the "Talk to us" line opens a mail to `oauthpilot@gmail.com`. Change `TEAM.href` if needed.
