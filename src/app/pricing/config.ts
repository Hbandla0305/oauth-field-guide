import type { CreditPack, CreditPrice, Faq, Plan, TeamLine } from "@/components/pricing/types";
import { PRICES, SIGNUP_CREDITS } from "@/lib/credits";

/*
  OWNER CONFIG. Everything the pricing page (and the home page's pricing teaser) shows comes from
  here. See docs/PRICING.md. Server only: it is also what POST /api/waitlist validates plans against.
  - Only plans with `enabled: true` render.
  - Paid options have no checkout yet. Their button is "Join the waitlist" (`kind: "waitlist"`),
    which records the signed-in user's interest in that plan or pack.
*/

export const PROJECT_PASS_USD = 19;

export const PLANS: Plan[] = [
  {
    id: "free",
    enabled: true,
    name: "Free",
    price: `${SIGNUP_CREDITS} credits`,
    unit: "on sign-in",
    cadence: "Trial credits when you sign in. Guides need no account.",
    billing: "free",
    ai: "Runs on our AI provider, paid with credits",
    summary: "Read every guide without an account. Sign in with email, Google or GitHub to try the AI actions.",
    includes: ["Every guide, free and unlimited", `${SIGNUP_CREDITS} credits on sign-in`, "Questions, drafts and review packs", "Research a new app"],
    action: { kind: "link", label: `Sign in to get ${SIGNUP_CREDITS} credits`, href: "/signin?next=/pricing", primary: true },
  },
  {
    id: "own-key",
    enabled: true,
    name: "Your own AI provider",
    price: "$0",
    unit: "0 credits per AI action",
    cadence: "Free, once a test call passes",
    billing: "free",
    ai: "OpenAI, Claude or Groq today. Runs on your key; you pay your provider directly.",
    summary: "Add an OpenAI, Anthropic (Claude) or Groq key and AI actions stop costing credits. Gemini and OpenRouter keys are coming soon for running the agent.",
    includes: ["OpenAI, Claude and Groq today", "Gemini and OpenRouter coming soon", "One test call before the key is used", "Remove the key any time"],
    action: { kind: "link", label: "Add your API key", href: "/account" },
  },
  {
    id: "project-pass",
    enabled: true,
    name: "Project pass",
    featured: true,
    price: `$${PROJECT_PASS_USD}`,
    unit: "per provider approval",
    cadence: "One time, one flat price for every provider",
    billing: "one-time",
    ai: "Runs on our AI provider. No credits used.",
    summary: "One provider approval, from first setup until any user can connect. The agent does the AI work and drafts the paperwork.",
    // Matches docs/PROJECT_PASS.md.
    includes: [
      "One provider, one app",
      "Agent, paperwork and outreach drafts on our AI",
      "Hosted privacy and terms pages",
      "Status tracking and follow-up reminders",
      "Valid for the provider's own review window, up to 180 days",
    ],
    action: { kind: "waitlist", plan: "project-pass", primary: true },
  },
  {
    id: "lifetime",
    // Off by owner decision. Kept so it can be switched on later. AI always runs on the buyer's key.
    enabled: false,
    name: "Lifetime",
    price: "Not set",
    cadence: "One time, for good",
    billing: "one-time",
    ai: "AI runs on your own API key only. We never pay for its AI.",
    summary: "The agent and workspace features for every project you run, powered by the key you add. Our AI provider is not included.",
    includes: ["Agent and workspace features", "Every project you run", "Needs your own API key"],
    action: { kind: "soon", reason: "Lifetime isn't on sale." },
  },
  {
    id: "pro",
    // Off by owner decision. Kept so it can be switched on later.
    enabled: false,
    name: "Pro",
    price: "Not set",
    cadence: "Billed monthly, cancel any time",
    billing: "monthly",
    ai: "Runs on our AI provider. No credits used.",
    summary: "For people working on several provider approvals at once, without managing a key.",
    includes: ["Agent help across all your projects", "Drafts, review packs and research"],
    action: { kind: "soon", reason: "Pro isn't on sale." },
  },
];

// Volume discounts against the smallest pack's per-credit price. Credits never expire.
export const CREDIT_PACKS: CreditPack[] = [
  { id: "credits-50", credits: 50, usd: 5 },
  { id: "credits-120", credits: 120, usd: 10 },
  { id: "credits-300", credits: 300, usd: 20 },
  { id: "credits-1000", credits: 1000, usd: 50 },
];

export function perCredit(p: CreditPack): number {
  return p.usd / p.credits;
}

// Whole-percent saving against the first pack (17, 33, 50 for the packs above).
export function savingPercent(p: CreditPack): number {
  const base = perCredit(CREDIT_PACKS[0]);
  return Math.round((1 - perCredit(p) / base) * 100);
}

export function packName(p: CreditPack): string {
  return `${p.credits.toLocaleString("en-US")} credits`;
}

// Every plan or pack someone can join the waitlist for, id → the name shown back to them.
export const WAITLIST_PLANS: Record<string, string> = Object.fromEntries([
  ...PLANS.flatMap((p) => (p.enabled && p.action.kind === "waitlist" ? [[p.action.plan, `the ${p.name}`]] : [])),
  ...CREDIT_PACKS.map((p) => [p.id, `the ${packName(p)} pack`]),
]);

export const TEAM: TeamLine = {
  enabled: true,
  name: "Team",
  text: "Several people, several providers, one invoice.",
  label: "Talk to us",
  href: "mailto:oauthpilot@gmail.com?subject=OAuth%20Pilot%20for%20teams",
};

export const CREDIT_PRICES: CreditPrice[] = [
  { action: "Ask a question", detail: "An answer from one guide, with its sources.", credits: PRICES.question },
  { action: "Draft", detail: "A scope justification, a privacy policy section or a reply to a reviewer.", credits: PRICES.draft },
  { action: "Review pack", detail: "Everything a provider review asks for, drafted together.", credits: PRICES.pack },
  { action: "Research a new app", detail: "The agent researches an app that isn't in the library and saves the guide for everyone.", credits: PRICES.research },
];

export const FAQ: Faq[] = [
  {
    q: "What is a credit?",
    a: `A credit pays for one small AI action that runs on our AI provider. A question or a draft is ${PRICES.question} credit; a review pack or researching a new app is ${PRICES.pack}. Reading guides never uses credits, and with your own API key AI actions use none.`,
  },
  {
    q: "Do unused credits expire?",
    a: "No. Free and bought credits never expire.",
  },
  {
    q: "Can I buy a Project pass or credits today?",
    a: `Not yet: checkout isn't open. Join the waitlist for the plan or pack you want and it is recorded against your account. In the meantime your ${SIGNUP_CREDITS} free credits work, and your own API key makes AI actions free of credits.`,
  },
  {
    q: "Why is the Project pass one price for every provider?",
    a: `Because the work is the same shape everywhere: setup, permissions, paperwork, then the provider's review. $${PROJECT_PASS_USD} covers one app through one provider's approval, for that provider's own review window, up to 180 days.`,
  },
  {
    q: "What happens to my API key?",
    a: "We make one small test call to check it works, then use it only for the AI actions you ask for. It is stored encrypted (AES-256-GCM) and only its last 4 characters are ever shown back to you. Remove it from your account at any time and it stops being used straight away.",
  },
  {
    q: "Is there a subscription?",
    a: "No. Every paid option is a one-time payment, so nothing renews and there is nothing to cancel.",
  },
  {
    q: "Are the guides really free?",
    a: "Yes. Every guide, with its steps, timelines and evidence, is free to read with no account, on the website, in your editor and in Slack.",
  },
];
