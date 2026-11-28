"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useState } from "react";
import { Reading } from "@/components/ui/reading";
import { formatRange } from "@/lib/format";

export type ClearanceProvider = {
  slug: string;
  label: string;
  dev: string;
  prod: string;
  devHours: { min: number; max: number };
  prodHours: { min: number; max: number };
  waitingOn: string;
};

// Log scale from 15 minutes to 3 months, so an hour and ten weeks fit on one rail.
const MIN = 0.25;
const MAX = 2160;
const pos = (h: number) => Math.max(0, Math.min(100, (Math.log(h / MIN) / Math.log(MAX / MIN)) * 100));
const TICKS: [number, string][] = [
  [0.25, "15m"],
  [1, "1h"],
  [24, "1d"],
  [168, "1w"],
  [720, "1mo"],
  [2160, "3mo"],
];

function Bar({ from, to, className, min = 1.4 }: { from: number; to: number; className: string; min?: number }) {
  const width = Math.max(min, to - from) / 100;
  return (
    <span
      className={`absolute inset-y-0 left-0 w-full origin-left transition-transform duration-500 ease-[var(--ease-out-expo)] ${className}`}
      style={{ transform: `translateX(${from}%) scaleX(${width})` }}
    />
  );
}

// The hero instrument: pick a provider, see when it works for you and when it works for everyone.
export function Clearance({ providers }: { providers: ClearanceProvider[] }) {
  const [slug, setSlug] = useState(providers[0].slug);
  const p = providers.find((x) => x.slug === slug) ?? providers[0];
  const dl = pos(p.devHours.min);
  const dr = pos(p.devHours.max);
  const pl = pos(p.prodHours.min);
  const pr = pos(p.prodHours.max);

  return (
    <div className="panels" aria-label="Approval timeline">
      <div role="radiogroup" aria-label="Provider" className="flex flex-wrap gap-1.5 p-3">
        {providers.map((x) => {
          const on = x.slug === slug;
          return (
            <button
              key={x.slug}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSlug(x.slug)}
              className={`relative min-h-11 rounded-[var(--radius-pill)] px-4 text-[0.9375rem] font-medium transition-colors ${on ? "text-ink" : "text-muted hover:text-ink"}`}
            >
              {on && <motion.span layoutId="clearance-pill" className="absolute inset-0 rounded-[var(--radius-pill)] border border-cool bg-cool-soft" transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }} />}
              <span className="relative">{x.label}</span>
            </button>
          );
        })}
      </div>

      <div className="px-6 pt-7 pb-5">
        <p className="text-[0.9375rem] text-muted">Any user can connect after</p>
        <Reading value={formatRange(p.prod)} className="measured mt-1 text-[clamp(2.75rem,5.6vw,5.25rem)] leading-none tracking-[-0.04em]" />
        <p className="mt-4 text-[0.9375rem] text-muted">
          Works for you in dev after <Reading value={formatRange(p.dev)} className="measured text-cool" />
        </p>

        <div className="relative mt-7 h-3 overflow-hidden rounded-[4px] bg-faint" aria-hidden>
          <Bar from={dl} to={dr} className="bg-cool" />
          <span
            className="absolute top-[5px] left-0 h-0.5 w-full origin-left bg-line-2 transition-transform duration-500 ease-[var(--ease-out-expo)]"
            style={{ transform: `translateX(${dr}%) scaleX(${Math.max(0, pl - dr) / 100})` }}
          />
          <Bar from={pl} to={pr} className="bg-ink" />
        </div>
        <div className="relative mt-2 h-5" aria-hidden>
          {TICKS.map(([h, label], i) => (
            <span
              key={label}
              className="measured absolute text-xs text-muted"
              style={{ left: `${pos(h)}%`, transform: `translateX(${i === 0 ? "0" : i === TICKS.length - 1 ? "-100%" : "-50%"})` }}
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-5">
        <div className="max-w-[56ch]">
          <p className="text-[0.9375rem] text-muted">What you wait on</p>
          <p className="mt-1 text-ink-2">{p.waitingOn}</p>
        </div>
        <Link href={`/guides/${p.slug}`} className="btn">
          Open the {p.label} guide
        </Link>
      </div>
    </div>
  );
}
