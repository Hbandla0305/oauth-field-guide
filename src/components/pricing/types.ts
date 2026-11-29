// Shapes for the pricing page. The values live in src/app/pricing/config.ts.

export type Billing = "free" | "one-time" | "monthly";

export type PlanAction =
  | { kind: "link"; label: string; href: string; primary?: boolean }
  // A paid plan with no checkout yet: register interest instead (POST /api/waitlist).
  | { kind: "waitlist"; plan: string; primary?: boolean }
  // Not on sale and not taking sign-ups: a real disabled button plus the reason.
  | { kind: "soon"; reason: string };

export type Plan = {
  id: string;
  // Only enabled plans render.
  enabled: boolean;
  name: string;
  // Shown in mono.
  price: string;
  // What the price is per, under it (e.g. "per provider approval").
  unit?: string;
  cadence: string;
  // The plan the page leads with. Gets a short "Main plan" note, never a different colour.
  featured?: boolean;
  billing: Billing;
  // Whose AI runs the actions on this plan. Machine side, so it is set in cool blue.
  ai: string;
  summary: string;
  includes: string[];
  action: PlanAction;
};

// One credit pack. Price in whole US dollars; the per-credit price and the saving are derived.
export type CreditPack = { id: string; credits: number; usd: number };

export type TeamLine = {
  enabled: boolean;
  name: string;
  text: string;
  label: string;
  href: string;
};

export type CreditPrice = { action: string; detail: string; credits: number };

export type Faq = { q: string; a: string };
