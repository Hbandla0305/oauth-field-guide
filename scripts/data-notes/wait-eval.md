# Wait estimate eval set (`src/data/wait-eval.json`)

Collected 2026-12-05. Independent ground truth for the dev and prod wait estimates. The estimate files (`src/data/guides/*.json`, `src/data/wait-models/`) were not read while building this, so the set is not circular with them. Only guide file names were used, to pick slugs.

## Method

1. Searched provider developer forums (discuss.google.dev, community.shopify.dev, devforum.zoom.us, community.developer.atlassian.com, communityforums.atmeta.com, Docusign Community, Microsoft Q&A, Intuit, HubSpot, Dropbox, Box), GitHub issues of open source and commercial projects, dev.to, personal and vendor blogs, and Hacker News.
2. Opened every source cited (WebFetch, or the GitHub API for issues) and kept only reports with a dated start and a dated or clearly stated outcome. Reports only seen in a search snippet were dropped.
3. Converted elapsed calendar time to hours: 1 day = 24, 1 week = 168, 1 month = 720. Ranges use the midpoint, stated in the note.
4. Tiers use the ids from the brief. Descriptive ids where none fit: `app-store` (Shopify public listing), `privileged-intents` (Discord), `public-developer` (Amazon SP-API), `business-verification` (Meta), `default` (Docusign go-live).

Not possible here: Reddit (blocked to the fetcher), Medium (HTTP 403), X developer community (403). Those are where many timelines live, so they are a gap, not an absence of data.

## Fields beyond the brief

- `evidence` on every row: `firsthand` (one dated report about the poster's own app), `practitioner-aggregate` (a practitioner summarising their own repeated submissions), `secondhand` (a blog recounting someone else's case), `provider-statement` (a dated queue-time statement by provider staff). Drop `provider-statement` rows when scoring estimates that were built from provider docs, or the score is partly circular.
- `lowerBounds` (separate array, same shape): reports where the outcome had not happened yet when posted. `observedHours` is time elapsed so far, so the true wait is at least that. Use them as a check ("estimate should not be below this") and never as point values. They were kept out of `cases` so a naive scorer cannot mistake them for outcomes.

## Coverage

| Provider | Cases | Lower bounds | Tiers | Observed | Case hours |
|---|---|---|---|---|---|
| google | 8 | 4 | basic, sensitive, restricted | 2024-01 to 2026-10 | 48, 60, 360, 456, 456, 528, 1248, 1584 |
| shopify | 6 | 0 | app-store | 2025-09 to 2026-09 | 384, 504, 504, 504, 600, 864 |
| atlassian | 3 | 0 | marketplace | 2019-10 to 2020-09 | 192, 360, 864 |
| meta | 2 | 1 | advanced, business-verification | 2025-06 to 2026-11 | 48, 432 |
| amazon-sp-api | 1 | 2 | public-developer | 2026-10 to 2026-11 | 648 |
| docusign | 1 | 1 | default | 2024-08 to 2024-12 | 72 |
| discord | 1 | 0 | privileged-intents | 2026-10 | 3048 |
| hubspot | 1 | 0 | marketplace | 2026-08 | 408 |
| microsoft | 1 | 0 | multi-tenant (dev) | 2026-10 | 24 |
| slack | 1 | 0 | marketplace | 2018-09 | 168 |
| zoom | 1 | 0 | marketplace | 2026-05 | 480 |
| **Total** | **26** | **8** | | | |

Only one `dev` clock case (Microsoft). Dev access is instant or self-serve for most providers, so few people write about it.

## What the data says

- **Google sensitive scope review is badly backed up in 2026.** Google's FAQ says about 10 business days. Four 2026 forum threads were still pending after 49 to 86 days, all past the branding step and stuck on privacy policy review with no Trust and Safety contact. Completed 2024 cases took 2 to 2.5 days.
- **Google restricted (CASA) cases ran 15 to 66 days.** Re-verifications of existing Drive apps were fastest (15 and 22 days). A first-time Gmail CASA Tier 2 took 52 days. Brand-only (basic) verification took about 19 days in both cases, because a privacy policy fix added a round each time.
- **Shopify app store is consistent at about 2.5 to 5 weeks** (16 to 36 days, median 21). Most of the wait is the queue before a reviewer is assigned. One approval came 2 hours after assignment, at day 36.
- **Meta App Review slowed about ninefold in a year,** according to one practitioner: 1 to 3 days for clean submissions until 2025, 17 to 19 days by May 2026. A business verification was still pending at 31 days.
- **Discord privileged intents: 127 days** from first submission to grant, after four rejections. Discord says verification usually takes 4 to 5 business days.
- **Amazon SP-API developer registration:** Amazon says 1 to 2 weeks for standard roles. The amzn/selling-partner-api-models repo has a dozen 2026 threads at 21 to 56 days pending. One partial approval came at 27 days.
- **Docusign:** staff say go-live is usually done within 3 business days, but threads from Nov to Dec 2024 show 7 to 13+ days pending.

## Known biases

- **People post when it is slow.** Forum threads are mostly opened by people who are stuck, so the set skews long. Fast approvals go unreported. The lower bounds are entirely this kind of thread.
- **Survivorship and silence.** Few people come back to post the outcome. Completed cases tend to come from people who write retrospectives (blogs, dev.to, GitHub maintainers), who may be more careful submitters than average.
- **Reviewer rounds are counted in.** Most completed cases include one or more rejections and fixes. The clock includes developer fix time, which matches what a user experiences but is not pure queue time.
- **Re-verification vs first submission.** Several Google restricted cases are existing apps being re-verified, which may be faster than a first submission.
- **Start dates are sometimes approximate.** Where a start was inferred (for example from an issue opening date), the note says so.
- **Old cases for some providers.** Atlassian (2019 to 2020, pre-Forge) and Slack (2018) only have old completed reports, and current pipelines differ.

## Gaps (no usable completed report found)

- **Missing entirely:** Salesforce AppExchange security review, LinkedIn partner programs, Dropbox production approval, X/Twitter, QuickBooks/Intuit app review, Xero certification, Notion, Asana, Stripe Apps, YouTube quota audit, Box, Microsoft publisher verification and admin consent.
- **Thin (one case or old):** Slack marketplace (2018 only), Zoom, HubSpot (secondhand), Microsoft (one dev case), Meta (aggregate only), Discord, Docusign.
- **Clock:** almost no `dev` cases.
- **Next steps:** Reddit (r/webdev, r/SaaS, r/googlecloud, r/shopifyDev) and Medium would add many cases if a fetcher with access is used. Asking OAuth Pilot users to report their own dates would give unbiased data over time.
