# Wait models research log, batch 1 (researched 2026-12-05)

Typical figures below come from a local longest-path sum over the default tier, following the contract rules. They are rough.

| Slug | Default tier | Typical prod | Confidence | Hardest unknowns |
|---|---|---|---|---|
| google | restricted | about 7.5 weeks | medium | CASA lab duration (only a 2024 vendor comparison); how Google's 6 week figure splits between review and assessment; 2026 forum threads show silent queues of 2+ months even for sensitive scopes |
| youtube | readonly | about 4 weeks | low-medium | youtube.readonly being sensitive is inferred; the quota audit has no SLA at all (developer reports say weeks to months) |
| google-ads | basic | about 3.5 weeks | medium | Google Ads docs call the adwords scope restricted while forum staff say sensitive; Basic approval time is not stated |
| microsoft | admin-consent | about 1.5 weeks | medium-high | Partner verification document requests (a 40 day stuck report from July 2026); customer admin consent turnaround is per tenant |
| meta | instagram | about 3.5 weeks | medium | Business Verification has no SLA (2026 reports of 22 to 60 business days); access verification figure is from 2022 |
| slack | marketplace | about 13 weeks | medium | Slack publishes maximums only (10 business days, 10 weeks); time to reach 10 active workspaces depends on go-to-market |
| atlassian | shared | same day | high for shared, medium for approved | 3LO approval queue; per-tenant rate limit pool review has no SLA (in notes) |
| zendesk | global | about 4 weeks | low-medium | Sponsored d3v- account and global OAuth client approvals have no published timeline |
| hubspot | marketplace | about 4 weeks | medium | Time to 3 unaffiliated active installs; how often feedback rounds happen |
| salesforce | core | about 2 days | medium | Customer admin install turnaround; whether External Client App packaging is quicker than estimated |
| notion | any-workspace | same day | high | Whether the listing security review mentioned in search snippets is separate from the 5 to 10 day review |
| github | app-repo | about 1 day | high | Org owner turnaround (per org, no SLA) |
| linear | app-actor | same day | high | Admin install turnaround; no review is documented anywhere |
| supabase | database | same day | high | Scoped access private beta needs a support ticket (not modelled) |
| vercel | integration-read | same day | medium-high | Create page says "once approved" in the overview but "available for external users" after creation; modelled as a 20 percent chance light check |

## Contract friction

- Tiers are meant as scope tiers, but for Slack, HubSpot, Atlassian, Notion and Salesforce the review path changes with distribution (unlisted vs listed), not scopes. Those tiers repeat the same scopes with different labels.
- Install thresholds (Slack 10 active workspaces, HubSpot 3 unaffiliated installs) are modelled as `fixed-calendar` parts owned by `you`; they depend on go-to-market, not the provider.
- Per-customer approvals (Microsoft tenant admin, GitHub org owner, Linear workspace admin, Salesforce package install) are counted once for a typical first customer.
- Change rounds that later parts depend on are listed in `after` alongside the step they follow, so the chain holds whether the engine zeroes or drops a skipped probabilistic part.
