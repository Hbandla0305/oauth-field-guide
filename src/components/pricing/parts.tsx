import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BorderBeam } from "@/components/ui/border-beam";
import { NumberTicker } from "@/components/ui/number-ticker";
import type { CreditPack, CreditPrice, Faq, Plan, PlanAction, TeamLine } from "./types";
import { WaitlistButton } from "./waitlist";

// Building blocks for /pricing. Server components; the waitlist button, the ticker and the beam
// are the only client pieces.

// Static class names so Tailwind sees them. Stacked until lg, then one column per plan.
const COLS: Record<number, string> = {
  1: "",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
};

function Action({ id, action, name }: { id: string; action: PlanAction; name: string }) {
  if (action.kind === "link") {
    return (
      <Link href={action.href} className={`btn w-full ${action.primary ? "btn-primary" : ""}`}>
        {action.label}
      </Link>
    );
  }
  if (action.kind === "waitlist") return <WaitlistButton plan={action.plan} name={`the ${name}`} primary={action.primary} />;
  const why = `${id}-soon`;
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn w-full" disabled aria-disabled="true" aria-describedby={why}>
        Not on sale
      </button>
      <p id={why} className="text-sm text-muted">
        {action.reason}
      </p>
    </div>
  );
}

export function PlanGrid({ plans }: { plans: Plan[] }) {
  return (
    <ul className={`panels grid-cols-1 ${COLS[Math.min(plans.length, 4)] ?? ""}`} aria-label="Plans">
      {plans.map((p, i) => (
        <li key={p.id} data-reveal-item style={{ "--i": i } as CSSProperties} className="relative flex flex-col gap-6 p-6 sm:p-7">
          {p.featured && <BorderBeam size={90} delay={0} laps={2} borderWidth={1.5} outset={false} gradient="linear-gradient(to left in oklab, var(--c-accent), var(--c-person), transparent)" ease="linear" fade="out" startOnView />}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-[1.375rem] leading-tight">{p.name}</h3>
              {p.featured && <span className="text-[0.875rem] font-medium text-person">Main plan</span>}
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="measured text-[2.25rem] leading-none tracking-[-0.03em] text-ink">{p.price}</span>
              {p.unit && <span className="text-[0.9375rem] text-ink-2">{p.unit}</span>}
            </p>
            <p className="text-[0.9375rem] text-muted">{p.cadence}</p>
          </div>
          <p className="border-l-2 border-cool pl-3 text-[0.9375rem] text-cool">{p.ai}</p>
          <p className="leading-relaxed text-ink-2">{p.summary}</p>
          <ul className="flex flex-col gap-2 text-[0.9375rem] text-ink-2">
            {p.includes.map((item) => (
              <li key={item} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-2">
                <span aria-hidden className="text-muted">
                  +
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-2">
            <Action id={p.id} action={p.action} name={p.name} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// The four credit packs. Per-credit price and saving are worked out from credits and price, so
// they can't disagree with the headline numbers.
export function PackGrid({ packs, perCredit, saving, packName }: { packs: CreditPack[]; perCredit: (p: CreditPack) => number; saving: (p: CreditPack) => number; packName: (p: CreditPack) => string }) {
  const best = Math.max(...packs.map(saving));
  return (
    <ul className="panels grid-cols-2 lg:grid-cols-4" aria-label="Credit packs">
      {packs.map((p, i) => {
        const save = saving(p);
        return (
          <li key={p.id} data-reveal-item style={{ "--i": i } as CSSProperties} className="flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <h3 className="flex flex-wrap items-baseline gap-x-2 text-[1.125rem] leading-tight">
                <span className="measured text-[1.75rem] tracking-[-0.03em]">{p.credits.toLocaleString("en-US")}</span> credits
              </h3>
              <p className="measured text-[1.25rem] text-ink">${p.usd}</p>
            </div>
            <dl className="flex flex-col gap-1.5 border-t border-line pt-4 text-[0.9375rem]">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Per credit</dt>
                <dd>
                  <NumberTicker value={perCredit(p)} decimals={3} prefix="$" delay={0.08 * i} duration={0.7} amount={0.6} reserveWidth className="measured text-ink" />
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">Saving</dt>
                <dd className={save > 0 ? "text-ok" : "text-muted"}>{save > 0 ? <NumberTicker value={save} prefix="−" suffix="%" delay={0.08 * i + 0.1} duration={0.7} amount={0.6} reserveWidth className="measured" /> : <span className="measured">base</span>}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted">{save === best && save > 0 ? "Lowest price per credit" : save > 0 ? `Save ${save}% on every credit` : "The smallest top-up"}</p>
            <div className="mt-auto">
              <WaitlistButton plan={p.id} name={`the ${packName(p)} pack`} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TeamRow({ team }: { team: TeamLine }) {
  return (
    <div className="mt-4 flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-surface px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-ink-2">
        <span className="font-medium text-ink">{team.name}.</span> {team.text}
      </p>
      <a href={team.href} className="btn shrink-0">
        {team.label}
      </a>
    </div>
  );
}

// How often each enabled plan charges. Derived from the plans, so it can't drift from the grid.
export function Cadence({ plans }: { plans: Pick<Plan, "name" | "billing">[] }) {
  const groups: { title: string; note: string; names: string[] }[] = [
    { title: "Nothing", note: "No card, no charge from us.", names: plans.filter((p) => p.billing === "free").map((p) => p.name) },
    { title: "Once", note: "Pay one time. Nothing renews and there is nothing to cancel.", names: plans.filter((p) => p.billing === "one-time").map((p) => p.name) },
    { title: "Every month", note: "Renews monthly until you cancel.", names: plans.filter((p) => p.billing === "monthly").map((p) => p.name) },
  ].filter((g) => g.names.length > 0);
  const noMonthly = !plans.some((p) => p.billing === "monthly");
  return (
    <div className="flex flex-col gap-4">
      <div className={`panels grid-cols-1 ${groups.length === 3 ? "md:grid-cols-3" : groups.length === 2 ? "md:grid-cols-2" : ""}`}>
        {groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-2 p-6">
            <h3 className="text-[1.25rem] leading-tight">{g.title}</h3>
            <p className="text-ink">{g.names.join(", ")}</p>
            <p className="text-[0.9375rem] text-muted">{g.note}</p>
          </div>
        ))}
      </div>
      <p className="text-[0.9375rem] text-muted">
        {noMonthly ? "There is no subscription and no annual plan. Every price on this page is paid once or not at all." : "Prices are shown as they are charged. There is no annual plan."}
      </p>
    </div>
  );
}

export function CreditTable({ prices }: { prices: CreditPrice[] }) {
  return (
    <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface text-left">
      <caption className="sr-only">Credits per AI action</caption>
      <thead>
        <tr className="text-[0.9375rem] text-muted">
          <th scope="col" className="px-4 py-3 sm:px-6 font-normal">
            Action
          </th>
          <th scope="col" className="hidden px-4 py-3 sm:px-6 font-normal md:table-cell">
            What you get
          </th>
          <th scope="col" className="px-4 py-3 sm:px-6 text-right font-normal">
            Credits
          </th>
          <th scope="col" className="px-4 py-3 sm:px-6 text-right font-normal">
            With your key
          </th>
        </tr>
      </thead>
      <tbody>
        {prices.map((c) => (
          <tr key={c.action}>
            <th scope="row" className="border-t border-line px-4 py-4 sm:px-6 align-top font-medium">
              {c.action}
              <span className="mt-1 block font-normal text-[0.9375rem] text-ink-2 md:hidden">{c.detail}</span>
            </th>
            <td className="hidden border-t border-line px-4 py-4 sm:px-6 align-top text-ink-2 md:table-cell">{c.detail}</td>
            <td className="measured border-t border-line px-4 py-4 sm:px-6 text-right align-top text-[1.125rem]">{c.credits}</td>
            <td className="measured border-t border-line px-4 py-4 sm:px-6 text-right align-top text-[1.125rem] text-cool">0</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="panels">
      {items.map((f) => (
        <details key={f.q} className="group px-6 py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
            {f.q}
            <span aria-hidden className="measured text-muted group-open:hidden">
              +
            </span>
            <span aria-hidden className="measured hidden text-muted group-open:inline">
              -
            </span>
          </summary>
          <p className="mt-3 max-w-[72ch] leading-relaxed text-ink-2">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function SectionHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex max-w-[720px] flex-col gap-3">
      <h2 id={id} className="text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.06]">
        {title}
      </h2>
      {children && <p className="max-w-[60ch] text-muted">{children}</p>}
    </div>
  );
}
