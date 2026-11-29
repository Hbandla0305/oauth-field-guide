// What the agent can do, as blocks. Shipped tools match src/lib/agent/pipeline.ts and the
// assistant's draft tasks; planned ones match docs/PLAN-v2.md ("The agent") and say so.

export type GlyphId =
  | "identify"
  | "probe"
  | "docs"
  | "attempt"
  | "dig"
  | "audit"
  | "draft"
  | "key"
  | "redirect"
  | "outreach"
  | "monitor"
  | "create"
  | "plugin"
  | "person";

export type Tool = {
  id: GlyphId;
  label: string;
  // A shorter label for the compact composition.
  short: string;
  // What the core's readout says while this tool works.
  doing: string;
  caption: string;
  soon?: boolean;
};

export const SHIPPED: Tool[] = [
  {
    id: "identify",
    label: "Identifies the app",
    short: "Identifies the app",
    doing: "identifying the app",
    caption: "Works out which app you mean from a name or a link, and stops early for anything that isn't an app with its own OAuth.",
  },
  {
    id: "probe",
    label: "Probes OAuth metadata",
    short: "Probes metadata",
    doing: "probing metadata",
    caption: "Fetches the provider's OAuth and OpenID discovery documents live, logged out, so the endpoints come from the provider itself.",
  },
  {
    id: "docs",
    label: "Reads the official docs",
    short: "Reads the docs",
    doing: "reading the docs",
    caption: "Finds and reads the provider's own developer docs, and cites the page behind every step it writes.",
  },
  {
    id: "attempt",
    label: "Tries setup, logged out",
    short: "Tries setup",
    doing: "trying setup",
    caption: "Calls the authorize and token endpoints with a test app that doesn't exist and opens the developer portal, then records what came back.",
  },
  {
    id: "dig",
    label: "Digs into open questions",
    short: "Digs deeper",
    doing: "digging deeper",
    caption: "Decides whether what is still unclear is worth more reading, reads more pages, and revises the guide.",
  },
  {
    id: "audit",
    label: "Audits every claim",
    short: "Audits claims",
    doing: "auditing claims",
    caption: "Checks that every cited link resolves, then audits each claim against its sources and downgrades anything they don't support.",
  },
  {
    id: "draft",
    label: "Drafts the paperwork",
    short: "Drafts paperwork",
    doing: "drafting documents",
    caption: "With the assistant: a privacy policy section, scope justifications, a demo script and the full review pack, for you to edit and send.",
  },
  {
    id: "key",
    label: "Our AI or your key",
    short: "Our AI or your key",
    doing: "choosing a model",
    caption: "Runs on our AI with credits, or on your own OpenAI, Claude or Groq key for no credits at all.",
  },
];

export const PLANNED: Tool[] = [
  {
    id: "redirect",
    label: "Checks your redirect URIs",
    short: "Checks redirect URIs",
    doing: "",
    caption: "Coming soon. Will compare the callback URLs your app sends with the ones registered in the provider's console.",
    soon: true,
  },
  {
    id: "outreach",
    label: "Drafts reviewer outreach",
    short: "Drafts outreach",
    doing: "",
    caption: "Coming soon. Will find the right review or support channel and draft the message, for you to send.",
    soon: true,
  },
  {
    id: "monitor",
    label: "Monitors review status",
    short: "Monitors reviews",
    doing: "",
    caption: "Coming soon. Will watch the provider's review docs and nudge you when a follow-up is due.",
    soon: true,
  },
  {
    id: "create",
    label: "Creates the app by API",
    short: "Creates the app",
    doing: "",
    caption: "Coming soon. Will create or update your app where the provider's API allows it, after you consent once.",
    soon: true,
  },
  {
    id: "plugin",
    label: "Works in your repo",
    short: "Works in your repo",
    doing: "",
    caption: "Coming soon. An editor plugin that writes the OAuth integration into your code, on your own machine.",
    soon: true,
  },
];

export const CORE_CAPTION = "One tool-using agent. It plans the run, calls each tool, checks its own work and keeps a research trail you can read.";
export const PERSON_CAPTION = "You. The agent stops and asks before anything is sent, submitted or changed in your provider account.";

// The five shipped tools the compact composition shows.
export const COMPACT_IDS: GlyphId[] = ["probe", "docs", "attempt", "audit", "draft"];
