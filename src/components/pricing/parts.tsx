import Link from "next/link";
import type { ReactNode } from "react";
import type { CreditPrice, Faq, Plan, PlanAction, TeamLine } from "./types";

// Building blocks for /pricing. Server-rendered, no client JavaScript.

// Text with [PLACEHOLDER] tokens: each token becomes a dashed slot so an unfilled price is obvious.
export function Slots({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\])/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        /^\[[^\]]+\]$/.test(p) ? (
          <span key={i} data-placeholder className="rounded-[4px] border border-dashed border-line-2 px-1 text-muted">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

// Static class names so Tailwind sees them. Stacked until xl, then one column per plan.
const COLS: Record<number, string> = {
  1: "",
  2: "xl:grid-cols-2",
  3: "xl:grid-cols-3",
  4: "xl:grid-cols-4",
  5: "xl:grid-cols-5",
  6: "xl:grid-cols-6",
  7: "xl:grid-cols-7",
};

function Action({ id, action }: { id: string; action: PlanAction }) {
  if (action.kind === "link") {
    return (
      <Link href={action.href} className={`btn w-full ${action.primary ? "btn-primary" : ""}`}>
        {action.label}
      </Link>
    );
  }
  const why = `${id}-soon`;
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn w-full" disabled aria-disabled="true" aria-describedby={why}>
        Coming soon
      </button>
      <p id={why} className="text-sm text-muted">
        {action.reason}
      </p>
    </div>
  );
}

export function PlanGrid({ plans }: { plans: Plan[] }) {
  return (
    <ul className={`panels grid-cols-1 ${COLS[Math.min(plans.length, 7)] ?? ""}`} aria-label="Plans">
      {plans.map((p) => (
        <li key={p.id} className="flex flex-col gap-6 p-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-[1.375rem] leading-tight">{p.name}</h3>
              {p.featured && <span className="text-[0.875rem] text-person">Main plan</span>}
            </div>
            <p className="measured text-[1.5rem] leading-tight text-ink">
              <Slots text={p.price} />
            </p>
            <p className="text-[0.9375rem] text-muted">{p.cadence}</p>
            {p.tiers && (
              <dl className="mt-1 flex flex-col border-t border-line text-[0.9375rem]">
                {p.tiers.map((t) => (
                  <div key={t.label} className="flex items-baseline justify-between gap-3 border-b border-line py-2">
                    <dt className="text-ink-2">{t.label}</dt>
                    <dd className="measured text-ink">
                      <Slots text={t.price} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <p className="border-l-2 border-cool pl-3 text-[0.9375rem] text-cool">{p.ai}</p>
          <p className="leading-relaxed text-ink-2">{p.summary}</p>
          <ul className="flex flex-col gap-2 text-[0.9375rem] text-ink-2">
            {p.includes.map((item) => (
              <li key={item} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-2">
                <span aria-hidden className="text-muted">
                  +
                </span>
                <span>
                  <Slots text={item} />
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-2">
            <Action id={p.id} action={p.action} />
          </div>
        </li>
      ))}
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
export function Cadence({ plans }: { plans: Plan[] }) {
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
          <p className="mt-3 max-w-[72ch] leading-relaxed text-ink-2">
            <Slots text={f.a} />
          </p>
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
