// The site's navigation, in one place, so the header menus, the mobile sheet and the footer can't
// drift apart. Only pages that exist are listed: no status page or changelog until there is one.
export const REPO = "https://github.com/Hbandla0305/oauth-field-guide";
export const CONTACT = "oauthpilot@gmail.com";

export type NavItem = { href: string; label: string; description: string; external?: boolean };

export const PRODUCT: NavItem[] = [
  { href: "/guides", label: "Guides", description: "110+ providers, ranked by how long approval really takes." },
  { href: "/how-it-works", label: "How it works", description: "Permissions, review tiers, and how every claim is sourced." },
  { href: "/agent", label: "The agent", description: "What it reads, checks and drafts while you wait." },
  { href: "/pricing", label: "Pricing", description: "Guides are free. Pay only when the AI runs on our provider." },
  { href: "/use", label: "In your editor", description: "Claude Code, Cursor, VS Code and Slack, over MCP." },
];

export const RESOURCES: NavItem[] = [
  { href: `${REPO}/blob/main/docs/VERIFICATION.md`, label: "How guides are checked", description: "Agent research, a second-agent fact check, then a person.", external: true },
  { href: REPO, label: "Source on GitHub", description: "Every guide and every line of the app, in the open.", external: true },
  { href: "/releases", label: "Release notes", description: "What changed for you, release by release." },
  { href: "/privacy", label: "Privacy", description: "What we collect, why, and how to delete it." },
  { href: "/terms", label: "Terms", description: "The rules for using OAuth Pilot." },
];

export const SIGNUP_HREF = "/signin?mode=signup";
