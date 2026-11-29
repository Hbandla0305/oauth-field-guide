# Pricing

The pricing page at `/pricing` is built but hidden. This file explains the model, what each plan
includes, what the owner still has to decide, and how to switch the page on.

Everything the page shows comes from one config block at the top of `src/app/pricing/page.tsx`:
`PLANS`, `TEAM`, `CREDIT_PRICES` and `FAQ`. Prices are never invented: every unknown value is a
`[PRICE]`, `[N]` or `[DURATION]` slot, rendered on the page as a dashed box so nothing unfilled can
slip out unnoticed.

## The model

1. **Guides are free.** Every guide, on the website, in editors (MCP) and in Slack, with no account.
2. **5 trial credits on sign-in** (email, Google or GitHub). Credits pay for AI actions on our keys.
3. **Your own key is free.** With a working OpenAI or Groq key (Anthropic, Gemini and OpenRouter are
   coming soon for running the agent), AI actions cost 0 credits once a test call passes.
4. **Project pass** is the main product: a one-time payment per provider approval, with our AI
   included, priced by the provider's difficulty tier.
5. **Credit packs** are small one-time top-ups for people who only want a few more questions or drafts.

Credit prices per action:

| Action | Credits | With your own key |
|---|---|---|
| Ask a question | 1 | 0 |
| Draft (scope justification, policy section, reviewer reply) | 1 | 0 |
| Review pack | 3 | 0 |
| Research a new app | 3 | 0 |

## Plans in the config

| Plan | `enabled` | Price slot | Billing | Whose AI |
|---|---|---|---|---|
| Free | on | 5 credits | free | ours, paid with credits |
| Your own key | on | 0 credits | free | the user's key |
| Project pass | on | `From [PRICE]`, plus Trivial / Moderate / Hard / Gated `[PRICE]` | one-time | ours, no credits |
| Credit packs | on | `[N] credits for [PRICE]` | one-time | ours, paid with credits |
| Lifetime | **off** | `[PRICE]` | one-time | **the buyer's own key only** |
| Pro | **off** | `[PRICE] / month` | monthly | ours, no credits |
| Team (line below the plans) | on | none, "Talk to us" (mailto) | | |

Only enabled plans render. The "What you pay, and how often" section is derived from the enabled
plans' `billing` field, so it can't disagree with the grid. With Pro off it says there is no
subscription and no annual plan. There is deliberately no annual toggle.

### What each plan includes (as shown)

- **Free**: every guide; 5 credits on sign-in; questions, drafts and review packs; researching a new app.
  Button: "Sign in to get 5 credits" (amber) to `/signin?next=/pricing`.
- **Your own key**: OpenAI and Groq today; Anthropic, Gemini, OpenRouter coming soon; one test call
  before the key is used; remove the key any time. Button: "Add your API key" to `/account`.
- **Project pass** (marked "Main plan"). These lines are **placeholders to confirm against
  `docs/PROJECT_PASS.md`**, which holds the pass rules:
  - One provider, one app
  - Agent, paperwork and outreach drafts on our AI
  - Hosted privacy and terms pages
  - Status tracking and follow-up reminders
  - Valid until `[DURATION]`
- **Credit packs**: `[N]` credits per pack; spend on any AI action; no expiry; adds to free credits.
- **Lifetime** (off): agent and workspace features for every project, AI runs on the buyer's own key.
- **Pro** (off): agent help across all projects on our AI, with a `[N]` fair-use limit per month.

Paid plans show a real disabled button (`disabled`, `aria-disabled="true"`) labelled "Coming soon",
with a sentence explaining why, linked by `aria-describedby`. There is no checkout.

## One-time options vs monthly

| | Project pass | Credit packs | Lifetime (off) | Pro monthly (off) |
|---|---|---|---|---|
| Pays | once per provider approval | once per pack | once | every month |
| AI on | our keys | our keys (credits) | buyer's key only | our keys |
| Our cost after payment | bounded by one approval's scope and `[DURATION]` | bounded by the credits sold | none for AI | covered each month |
| Fits | a team shipping one integration | a few questions or drafts | heavy users with their own key | many approvals at once |
| Risk for us | scope creep inside one pass | low | low | churn, cancel handling |

**Owner note:** a lifetime plan on **our** AI keys is not offered. AI and Firecrawl costs continue
for as long as someone uses the product, but a one-time payment stops. That's why Lifetime is
defined as "your own API key only" and why the Project pass is limited to one provider, one app and
a `[DURATION]`.

## Open decisions for the owner

1. **Prices**: Project pass per tier (Trivial, Moderate, Hard, Gated) and the "From" headline,
   credit pack size `[N]` and `[PRICE]`, and Lifetime / Pro if they are ever switched on.
   Currency is up to you; type it into the price string (for example `$49`).
2. **Credit expiry**: the FAQ answer is a visible `[OWNER: ...]` placeholder, and the Credit packs
   card says "No expiry". Decide, then make both say the same thing.
3. **API key wording**: the FAQ answer about keys has an `[OWNER: ...]` note to confirm storage and
   encryption wording against the account code before showing.
4. **Project pass scope**: confirm the five lines above against `docs/PROJECT_PASS.md`, fill
   `[DURATION]`, and decide what happens when a provider rejects the app (another round included or not).
5. **Stripe products to create** (when checkout is built; nothing is wired today):
   - Project pass: one one-time Price per tier (4 Prices, one Product, or 4 Products).
   - Credit pack: one one-time Price per pack size; the webhook writes a `purchase` row to the credit ledger.
   - Lifetime (if on): one one-time Price, grants workspace features, no credits.
   - Pro (if on): one recurring monthly Price plus the Customer Portal for cancel.
6. **Team**: the "Talk to us" line opens a mail to `oauthpilot@gmail.com`. Change `TEAM.href` if needed.

## How to switch the page on

1. Fill every `[PRICE]`, `[N]` and `[DURATION]` in `PLANS` and resolve the `[OWNER: ...]` FAQ notes.
   Search the file for `[` to find them all.
2. Set `enabled` on each plan as wanted.
3. Set `PRICING_VISIBLE=true` in the environment. Without it, `/pricing` returns 404. The page reads
   the flag at request time, so no rebuild is needed.
4. While reviewing, the page sends `noindex, nofollow`. When ready for search, also set
   `PRICING_INDEXABLE=true`.
5. The page is not linked anywhere. To publish it, add links yourself (nav and footer in
   `src/app/layout.tsx`) and add `/pricing` to `src/app/sitemap.ts`.
6. Replace the "Coming soon" actions (`action: { kind: "soon", ... }`) with real checkout links
   once Stripe is wired.
