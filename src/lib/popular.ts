// "Popular first" ordering. There's no public usage data per OAuth app, so this is a stated
// heuristic: the guides people find most in Google Search (Search Console impressions, Aug–Nov
// 2026) first, then integrations agent builders commonly ask for. Everything else follows, hardest first.
export const POPULAR = [
  // Most searched (Search Console)
  "github", "atlassian", "youtube", "zendesk", "google-ads", "supabase", "vercel",
  // Common agent integrations
  "google", "slack", "microsoft", "notion", "hubspot", "salesforce", "linear", "meta", "linkedin",
  "sentry", "zoom", "asana", "dropbox", "airtable", "calendly", "shopify", "stripe",
  "intercom", "discord", "trello", "figma", "monday", "clickup", "box",
  "quickbooks", "xero", "docusign", "x", "gitlab", "pipedrive", "attio", "gong",
];

export const POPULAR_NOTE = "Popular first: the guides developers search for most, then other common agent integrations, then the rest hardest first.";

export function popularity(slug: string): number {
  const i = POPULAR.indexOf(slug);
  return i === -1 ? POPULAR.length : i;
}
