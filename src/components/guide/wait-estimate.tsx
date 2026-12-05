"use client";

import { useId, useMemo, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { WaitModel, WaitPart } from "@/lib/guide-schema";
import { headlineRange, isProviderSide, type WaitEstimate } from "@/lib/wait-model";
import { formatHours } from "@/lib/format";
import { EVIDENCE, type SourceIndex } from "../evidence";
import { HoverCard, InfoTip } from "../info-tip";
import { safeHref } from "@/lib/request-guard";
import { Reading } from "../ui/reading";
import { WaitRail } from "../ui/wait-rail";

// The verdict panel when a guide has a wait model: both clocks are computed by the engine for the
// tier the person picks, so the headline can't disagree with the parts listed under it. The server
// renders the default tier; picking another recomputes in the browser.

const WHO: Record<WaitPart["who"], { label: string; cls: string }> = {
  you: { label: "You", cls: "bg-accent-soft text-person" },
  provider: { label: "Provider", cls: "border border-line text-muted" },
  "third-party": { label: "Third party", cls: "border border-line text-muted" },
};

const BASIS: Record<WaitEstimate["basis"], string> = {
  tested: "Based on setups we observed",
  sourced: "Based mostly on the provider's own published times",
  inferred: "Based partly on our own reasoning from the sources",
  unverified: "Based mostly on developer reports",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const when = (d: string) => {
  const [y, m] = d.split("-");
  return m ? `${MONTHS[Number(m) - 1]} ${y}` : y;
};

export function basisSentence(est: WaitEstimate): string {
  const rough = est.basis === "inferred" || est.basis === "unverified";
  return `${BASIS[est.basis]}${est.oldestObserved ? `, from ${when(est.oldestObserved)} or later` : ""}${rough ? "; treat it as a rough guide." : "."}`;
}

export function ComputedVerdict({
  model,
  estimate,
  onTier,
  footer,
}: {
  model: WaitModel;
  estimate: WaitEstimate;
  onTier: (tier: string) => void;
  footer: ReactNode;
}) {
  const { dev, prod } = estimate;
  const sources: SourceIndex = useMemo(() => new Map(model.sources.map((s, i) => [s.id, { n: i + 1, title: s.title, url: s.url }])), [model]);
  const waiting = Math.max(0, prod.typical - prod.handsOn.typical);
  // No provider-side parts for this tier: reach is open as soon as it works for you.
  const noProd = !estimate.parts.some((t) => t.clock === "prod" && !model.parts.find((p) => p.id === t.id)?.recurring);
  // Repeats yearly: shown on their own line, never in the clocks.
  const recurring = model.parts.filter((p) => p.recurring && (p.tiers === null || p.tiers.includes(estimate.tier)));
  const share = prod.typical > 0 ? Math.min(1, prod.handsOn.typical / prod.typical) : 0;

  return (
    <section id="verdict" aria-label="How long it takes" className="panels mt-10 md:grid-cols-2">
      {model.tiers.length > 1 && (
        <div className="md:col-span-2">
          <TierPicker model={model} tier={estimate.tier} onTier={onTier} />
        </div>
      )}
      <div className="px-6 pt-6 pb-5">
        <p className="flex items-center text-[0.9375rem] text-muted">
          Works for you in dev
          <InfoTip label="How the dev time is worked out" align="start">
            <span className="block font-medium">How we worked this out</span>
            From the parts listed below: the longest chain of steps, not their sum. Typical is the usual case; plan for covers slow queues and weaker evidence.
          </InfoTip>
        </p>
        <p className="measured mt-1 overflow-hidden text-[clamp(2rem,3.4vw,2.75rem)] leading-none tracking-[-0.03em] text-cool">
          <RollIn delay={80}>
            <Reading value={formatHours(dev.typical)} />
          </RollIn>
        </p>
        <PlanFor hours={dev.planFor} />
      </div>
      <div className="px-6 pt-6 pb-5">
        <p className="flex items-center text-[0.9375rem] text-muted">
          Any user can connect
          <InfoTip label="How the any-user time is worked out" align="start">
            <span className="block font-medium">How we worked this out</span>
            Everything in dev, then the provider side for the access you picked. Typical is the usual case; plan for allows for slow reviews, a possible round of changes and weaker evidence. Review times vary, so this is not a promise.
          </InfoTip>
        </p>
        <p className="measured mt-1 overflow-hidden text-[clamp(2.5rem,4.6vw,3.75rem)] leading-none tracking-[-0.04em]">
          <RollIn delay={180}>
            <Reading value={formatHours(prod.typical)} />
          </RollIn>
        </p>
        {noProd ? <p className="mt-3 text-sm text-muted">As soon as it works for you. Nothing to wait on after that.</p> : <PlanFor hours={prod.planFor} />}
      </div>
      <div className="og-rail px-6 pt-5 pb-4 md:col-span-2">
        <WaitRail
          dev={{ min: dev.typical, max: dev.planFor }}
          prod={{ min: prod.typical, max: prod.planFor }}
          label={`Works for you after ${headlineRange(dev)}; any user after ${headlineRange(prod)}`}
        />
      </div>
      <div className="px-6 py-5 md:col-span-2">
        <p className="text-[0.9375rem] text-muted">Your time vs waiting</p>
        <p className="mt-1 text-ink-2">
          {prod.handsOn.typical > 0 ? (
            <>
              About <span className="measured text-person">{formatHours(prod.handsOn.typical, "effort")}</span> of your own work.{" "}
              {waiting > Math.max(0.25, prod.typical * 0.1) ? (
                <>
                  The rest of the <span className="measured text-ink">{formatHours(prod.typical)}</span> is waiting.
                </>
              ) : (
                "Almost none of it is waiting."
              )}
            </>
          ) : (
            <>Nothing here needs your hands; it is all waiting.</>
          )}
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-[4px] bg-faint" aria-hidden>
          <span
            className="block h-full origin-left bg-accent transition-transform duration-500 ease-[var(--ease-out-expo)] motion-reduce:transition-none"
            style={{ transform: `scaleX(${Math.max(prod.handsOn.typical > 0 ? 0.015 : 0, Math.round(share * 1000) / 1000)})` }}
          />
        </div>
      </div>
      <div className="px-6 py-5 md:col-span-2">
        <p className="text-sm text-ink-2">
          {basisSentence(estimate)} <span className="text-muted">Researched</span> <time className="measured text-ink-2">{model.researchedOn}</time>.
        </p>
        {recurring.length > 0 && (
          <p className="mt-2 text-sm text-ink-2">
            <span className="text-muted">Also plan for, every year: </span>
            {recurring.map((p, i) => (
              <span key={p.id}>
                {i > 0 && "; "}
                {p.label} <span className="measured text-muted">({formatHours({ min: p.hours.min, max: p.hours.max })})</span>
              </span>
            ))}
            . Not counted in the waits above.
          </p>
        )}
        {model.notes && <p className="mt-2 max-w-[70ch] text-sm text-muted">{model.notes}</p>}
        <Breakdown model={model} estimate={estimate} sources={sources} />
      </div>
      {footer}
    </section>
  );
}

function RollIn({ delay, children }: { delay: number; children: ReactNode }) {
  return (
    <span className="og-roll" style={{ "--og-d": `${delay}ms` } as CSSProperties}>
      {children}
    </span>
  );
}

function PlanFor({ hours }: { hours: number }) {
  return (
    <p className="mt-3 text-sm text-muted">
      Typical. Plan for{" "}
      <span className="measured text-ink-2">
        <Reading value={formatHours(hours)} />
      </span>
    </p>
  );
}

const TIER_GROUPS = [
  { kind: "scope", label: "Access your app asks for" },
  { kind: "distribution", label: "How you distribute it" },
] as const;

// Segmented radio groups, one per kind of tier (scopes, then distribution). Arrow keys move the
// choice within a group, Tab moves between groups. One choice across all of them.
function TierPicker({ model, tier, onTier }: { model: WaitModel; tier: string; onTier: (t: string) => void }) {
  const current = model.tiers.find((t) => t.id === tier) ?? model.tiers[0];
  const groups = TIER_GROUPS.map((g) => ({ ...g, tiers: model.tiers.filter((t) => (t.kind ?? "scope") === g.kind) })).filter((g) => g.tiers.length);

  return (
    <div className="space-y-3 px-6 pt-5 pb-4">
      {groups.map((g) => (
        <TierGroup key={g.kind} label={g.label} tiers={g.tiers} tier={tier} onTier={onTier} />
      ))}
      {current.scopes.length > 0 && (
        <details className="group mt-3 text-sm">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            {(current.kind ?? "scope") === "distribution" ? "Scopes it asks for" : "Scopes in this choice"}
            <Chevron />
          </summary>
          <ul className="mt-2 flex flex-wrap gap-1">
            {current.scopes.map((s) => (
              <li key={s}>
                <code className="measured max-w-full rounded-[4px] bg-faint px-1.5 py-0.5 text-xs [overflow-wrap:anywhere]" title={s}>
                  {s.replace(/^https:\/\/www\.googleapis\.com\/auth\//, "")}
                </code>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function TierGroup({ label, tiers, tier, onTier }: { label: string; tiers: WaitModel["tiers"]; tier: string; onTier: (t: string) => void }) {
  const labelId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = tiers.findIndex((t) => t.id === tier);

  function onKey(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (Math.max(index, 0) + step + tiers.length) % tiers.length;
    onTier(tiers[next].id);
    refs.current[next]?.focus();
  }

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <p id={labelId} className="text-[0.9375rem] text-muted">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} onKeyDown={onKey} className="grid gap-0.5 rounded-[var(--radius-card)] border border-line p-0.5 sm:inline-flex sm:self-start lg:self-auto">
        {tiers.map((t, i) => {
          const on = t.id === tier;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              // Roving focus: the chosen option, or the first when this group holds no choice.
              tabIndex={on || (index < 0 && i === 0) ? 0 : -1}
              onClick={() => onTier(t.id)}
              title={t.scopes.length ? t.scopes.join(", ") : undefined}
              className={`min-h-10 rounded-[4px] px-3.5 text-left text-sm transition-colors duration-200 sm:text-center ${on ? "bg-accent-soft font-medium text-person" : "text-muted hover:bg-faint hover:text-ink"}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// The critical path in order, with the parts that run alongside each step and the ones that only
// sometimes happen.
function Breakdown({ model, estimate, sources }: { model: WaitModel; estimate: WaitEstimate; sources: SourceIndex }) {
  const byId = new Map(model.parts.map((p) => [p.id, p]));
  const timing = new Map(estimate.parts.map((t) => [t.id, t]));
  const path = estimate.prod.path;
  const offPath = estimate.parts.filter((t) => t.inTypical && !t.onPath);
  // Each side part sits under the first path step it overlaps in time.
  const alongside = new Map<string, string[]>();
  const loose: string[] = [];
  for (const t of offPath) {
    const host = path.find((id) => {
      const h = timing.get(id)!;
      return byId.get(id)!.clock === t.clock && t.start < h.finish && t.finish > h.start;
    });
    if (host) alongside.set(host, [...(alongside.get(host) ?? []), t.id]);
    else loose.push(t.id);
  }
  const maybe = estimate.parts.filter((t) => t.inPlanFor && !t.inTypical).map((t) => t.id);
  const groups = [
    { title: "Until it works for you", ids: path.filter((id) => byId.get(id)!.clock === "dev"), clock: "dev" as const },
    { title: "Then, until any user can connect", ids: path.filter((id) => byId.get(id)!.clock === "prod"), clock: "prod" as const },
  ].filter((g) => g.ids.length);

  return (
    <details className="group mt-4">
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 font-medium text-ink hover:text-person [&::-webkit-details-marker]:hidden">
        How the wait adds up
        <Chevron />
      </summary>
      <div className="mt-3 space-y-6">
        {groups.map((g) => (
          <section key={g.clock}>
            <h3 className="text-sm text-muted">{g.title}</h3>
            <ol className="mt-2 divide-y divide-line rounded-[var(--radius-card)] border border-line">
              {g.ids.map((id) => (
                <li key={id} className="px-4 py-3">
                  <PartRow part={byId.get(id)!} sources={sources} />
                  {(alongside.get(id) ?? []).map((sid) => (
                    <div key={sid} className="mt-2 border-l-2 border-line pl-3">
                      <p className="text-xs text-muted">At the same time, so it adds no wait</p>
                      <PartRow part={byId.get(sid)!} sources={sources} />
                    </div>
                  ))}
                </li>
              ))}
              {loose
                .filter((sid) => byId.get(sid)!.clock === g.clock)
                .map((sid) => (
                  <li key={sid} className="px-4 py-3">
                    <p className="text-xs text-muted">Alongside the steps above, so it adds no wait</p>
                    <PartRow part={byId.get(sid)!} sources={sources} />
                  </li>
                ))}
            </ol>
          </section>
        ))}
        {maybe.length > 0 && (
          <section>
            <h3 className="text-sm text-muted">Might add time, counted in plan for only</h3>
            <ul className="mt-2 divide-y divide-line rounded-[var(--radius-card)] border border-line">
              {maybe.map((id) => (
                <li key={id} className="px-4 py-3">
                  <PartRow part={byId.get(id)!} sources={sources} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </details>
  );
}

function PartRow({ part, sources }: { part: WaitPart; sources: SourceIndex }) {
  const note =
    part.kind === "adoption" ? "Depends on how fast you get installs" : part.perCustomer ? "Each new customer's admin approves this" : null;
  return (
    // Adoption parts get a dashed amber edge: their length is up to you, not the provider.
    <div className={part.kind === "adoption" ? "border-l-2 border-dashed border-accent pl-3" : undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">{part.label}</span>
        <span className={`shrink-0 rounded-[4px] px-2 py-0.5 text-xs font-medium whitespace-nowrap ${WHO[part.who].cls}`}>{WHO[part.who].label}</span>
        {part.probability !== null && (
          <span className="measured shrink-0 text-xs text-muted" title="Chance this happens">
            {Math.round(part.probability * 100)}% chance
          </span>
        )}
        <span className="measured shrink-0 text-sm text-ink-2">{formatHours({ min: part.hours.min, max: part.hours.max })}</span>
        <PartEvidence evidence={part.evidence} sources={sources} />
      </div>
      {note && <p className="mt-1 text-xs text-person">{note}</p>}
    </div>
  );
}

// What the any-user wait hangs on for the picked tier: the provider-side and adoption parts on
// the prod critical path, in order. Replaces the stored "What you wait on" text when a model exists.
export function WaitingOn({ model, estimate }: { model: WaitModel; estimate: WaitEstimate }) {
  const byId = new Map(model.parts.map((p) => [p.id, p]));
  const prodPath = estimate.prod.path.map((id) => byId.get(id)!).filter((p) => p.clock === "prod");
  const waits = prodPath.filter((p) => isProviderSide(p) || p.kind === "adoption");
  if (!prodPath.length) return <>Nothing: any user can connect as soon as it works for you.</>;
  if (!waits.length) return <>Nothing from the provider; only your own steps.</>;
  return (
    <ol className="space-y-1">
      {waits.map((p, i) => (
        <li key={p.id} className="flex gap-2">
          <span className="measured text-muted">{i + 1}</span>
          <span>{p.label}</span>
        </li>
      ))}
    </ol>
  );
}

// Evidence chip for a part: the label, then the source count as its own small text (no joined
// meta string). Hover or click shows what the label means and links each source.
function PartEvidence({ evidence, sources }: { evidence: WaitPart["evidence"]; sources: SourceIndex }) {
  const e = EVIDENCE[evidence.label];
  const cited = evidence.sourceIds.flatMap((id) => (sources.has(id) ? [sources.get(id)!] : []));
  const count = cited.length ? `${cited.length} source${cited.length > 1 ? "s" : ""}` : null;
  return (
    <HoverCard
      label={`Evidence: ${e.label}${count ? `, ${count}` : ""}. Show details`}
      align="end"
      trigger={
        <span className="inline-flex items-center gap-3 text-xs">
          <span className={`inline-flex items-center gap-1 font-medium ${e.text}`}>
            <span className={`size-1.5 rounded-full ${e.dot}`} aria-hidden />
            {e.label}
          </span>
          {count && <span className="text-muted underline decoration-line-2 underline-offset-2">{count}</span>}
        </span>
      }
    >
      <span className="block font-medium">{e.label}</span>
      <span className="block text-surface/75">{e.meaning}.</span>
      {evidence.note && <span className="mt-2 block">{evidence.note}</span>}
      {cited.length > 0 && (
        <span className="mt-2 block space-y-1 border-t border-surface/15 pt-2">
          {cited.map((s) => (
            <a key={s.n} href={safeHref(s.url)} target="_blank" rel="noreferrer" className="block truncate underline decoration-surface/30 underline-offset-2 hover:decoration-surface">
              [{s.n}] {s.title}
            </a>
          ))}
        </span>
      )}
    </HoverCard>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden>
      <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
