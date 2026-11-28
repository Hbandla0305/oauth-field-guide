// The one place the public address and product name live. Set NEXT_PUBLIC_SITE_URL to override
// (e.g. on previews); everything that builds absolute links reads SITE_URL.
export const SITE_NAME = "OAuth Pilot";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://oauthpilot.hrudvibandla.com").replace(/\/$/, "");

// Earlier public hosts. Pages there redirect permanently to SITE_URL (see next.config.ts);
// API routes keep answering so existing Slack and MCP installs don't break.
export const LEGACY_HOSTS = ["oauth-guide-composio.hrudvibandla.com", "oauth-field-guide.vercel.app"];
