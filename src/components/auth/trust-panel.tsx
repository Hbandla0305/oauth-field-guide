import Link from "next/link";
import type { ReactNode } from "react";
import { BYOK_PRICE, PRICES, SIGNUP_CREDITS } from "@/lib/credits";
import type { ProviderId } from "@/lib/auth";
import { CreditMeter } from "./credit-meter";
import { NumberTicker } from "@/components/ui/number-ticker";
import { CheckIcon, EnvelopeIcon, GitHubMark, GoogleG, KeyIcon, LockIcon, TrashIcon } from "./marks";

// What each sign-in method shares with us. These match the scopes pinned in src/lib/auth.ts:
// Google openid/email/profile, GitHub read:user/user:email, and the address for email codes.
const SEES: Record<ProviderId | "email", { name: string; mark: ReactNode; sees: string; never: string }> = {
  google: { name: "Google", mark: <GoogleG size={18} />, sees: "Your name, email and profile picture.", never: "Nothing from Gmail, Drive or Calendar." },
  github: { name: "GitHub", mark: <GitHubMark size={18} />, sees: "Your public profile and email.", never: "No access to your repositories." },
  email: { name: "Email code", mark: <EnvelopeIcon size={18} />, sees: "Only your email address.", never: "No password to create or remember." },
};

const ROWS = [
  { label: "Ask about a guide", price: PRICES.question },
  { label: "Draft a document", price: PRICES.draft },
  { label: "Full review pack", price: PRICES.pack },
  { label: "Research a new app", price: PRICES.research },
];

function Point({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 text-cool">{icon}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

export function TrustPanel({ providers, email }: { providers: ProviderId[]; email: boolean }) {
  const methods = [...(["google", "github"] as const).filter((p) => providers.includes(p)), ...(email ? (["email"] as const) : [])];

  return (
    <aside aria-labelledby="trust-heading" className="panels">
      <section className="p-6 sm:p-7">
        <h2 id="trust-heading" className="text-xl">
          What you get
        </h2>
        <ul className="mt-4 flex flex-col gap-3 text-[0.9375rem]">
          <Point icon={<CheckIcon />}>
            <span className="text-ink">
              <NumberTicker value={SIGNUP_CREDITS} className="measured" /> free credits on sign-up.
            </span> <span className="text-muted">Spend them on the agent: questions, drafts, review packs.</span>
          </Point>
          <Point icon={<KeyIcon />}>
            <span className="text-ink">Free with your own AI provider.</span>{" "}
            <span className="text-muted">
              Add an OpenAI, Claude or Groq key and every action costs <span className="measured">{BYOK_PRICE}</span> credits.
            </span>
          </Point>
          <Point icon={<CheckIcon />}>
            <span className="text-ink">Every guide stays free to read,</span> <span className="text-muted">with or without an account.</span>
          </Point>
        </ul>
      </section>

      {methods.length > 0 && (
        <section className="p-6 sm:p-7">
          <h2 className="text-xl">Exactly what we can see</h2>
          <dl className="mt-4 flex flex-col gap-4 text-[0.9375rem]">
            {methods.map((m) => (
              <div key={m} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-3">
                <span className="mt-0.5 text-ink">{SEES[m].mark}</span>
                <div>
                  <dt className="font-medium">{SEES[m].name}</dt>
                  <dd className="text-muted">
                    {SEES[m].sees} {SEES[m].never}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="p-6 sm:p-7">
        <CreditMeter credits={SIGNUP_CREDITS} rows={ROWS} />
      </section>

      <section className="p-6 sm:p-7">
        <ul className="flex flex-col gap-3 text-[0.9375rem]">
          <Point icon={<LockIcon />}>
            <span className="text-ink">No passwords stored.</span> <span className="text-muted">You sign in through Google, GitHub or a one-time code.</span>
          </Point>
          <Point icon={<TrashIcon />}>
            <span className="text-ink">Delete your account any time</span>{" "}
            <span className="text-muted">
              from{" "}
              <Link href="/account" className="text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
                your account page
              </Link>
              . It is deleted straight away.
            </span>
          </Point>
        </ul>
        <p className="mt-5 flex gap-5 text-sm text-muted">
          <Link href="/privacy" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
            Privacy policy
          </Link>
          <Link href="/terms" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
            Terms of use
          </Link>
        </p>
      </section>
    </aside>
  );
}
