// Shapes for the pricing page. The values live in PLANS at the top of src/app/pricing/page.tsx.

export type Billing = "free" | "one-time" | "monthly";

export type PlanAction =
  | { kind: "link"; label: string; href: string; primary?: boolean }
  // A paid plan that can't be bought yet: a real disabled button plus the reason, never a fake checkout.
  | { kind: "soon"; reason: string };

export type Plan = {
  id: string;
  // Only enabled plans render. Flip these before switching the page on.
  enabled: boolean;
  name: string;
  // Shown in mono. Anything in [BRACKETS] renders as a visible slot for the owner to fill.
  price: string;
  // Optional price per provider difficulty tier (the Project pass). Rendered under the headline price.
  tiers?: { label: string; price: string }[];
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

export type TeamLine = {
  enabled: boolean;
  name: string;
  text: string;
  label: string;
  href: string;
};

export type CreditPrice = { action: string; detail: string; credits: number };

export type Faq = { q: string; a: string };
