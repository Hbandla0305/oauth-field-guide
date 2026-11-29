"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import { Reading } from "@/components/ui/reading";
import { usePlayable } from "@/components/ui/use-playable";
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

// How long each provider stays on show while the hero tours them on its own.
const CYCLE_MS = 3500;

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

function Bar({ from, to, className, min = 1.4, delay = 0 }: { from: number; to: number; className: string; min?: number; delay?: number }) {
  const width = Math.max(min, to - from) / 100;
  return (
    <span
      data-bar
      className={`absolute inset-y-0 left-0 w-full origin-left transition-transform duration-700 ease-[var(--ease-out-expo)] ${className}`}
      style={{ transform: `translateX(${from}%) scaleX(${width})`, transitionDelay: `${delay}ms` }}
    />
  );
}

// The hero instrument: pick a provider, see when it works for you and when it works for everyone.
// Left alone, it tours the providers; the first hover, focus or click on a chip hands it over for good.
export function Clearance({ providers }: { providers: ClearanceProvider[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [slug, setSlug] = useState(providers[0].slug);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const { play, seen, reduce } = usePlayable(ref, 0.35);
  const touring = auto && !reduce;
  const running = touring && play && !hover;

  const p = providers.find((x) => x.slug === slug) ?? providers[0];
  const dl = pos(p.devHours.min);
  const dr = pos(p.devHours.max);
  const pl = pos(p.prodHours.min);
  const pr = pos(p.prodHours.max);

  const next = () => {
    const i = providers.findIndex((x) => x.slug === slug);
    setSlug(providers[(i + 1) % providers.length].slug);
  };
  const takeOver = () => setAuto(false);

  return (
    <div ref={ref} className="panels" aria-label="Approval timeline" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <div className="relative flex items-center gap-2 p-3">
        <div role="radiogroup" aria-label="Provider" className="flex min-w-0 flex-1 flex-wrap gap-1.5" onPointerEnter={takeOver} onFocus={takeOver}>
          {providers.map((x) => {
            const on = x.slug === slug;
            return (
              <button
                key={x.slug}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  takeOver();
                  setSlug(x.slug);
                }}
                className={`relative min-h-11 rounded-[var(--radius-pill)] px-4 text-[0.9375rem] font-medium transition-colors ${on ? "text-ink" : "text-muted hover:text-ink"}`}
              >
                {on && <motion.span layoutId="clearance-pill" className="absolute inset-0 rounded-[var(--radius-pill)] border border-cool bg-cool-soft" transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }} />}
                <span className="relative">{x.label}</span>
              </button>
            );
          })}
        </div>
        {touring && (
          <button type="button" onClick={takeOver} aria-label="Stop the provider tour" className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-pill)] text-muted hover:bg-faint hover:text-ink">
            <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
              <rect x="2.5" y="2" width="2.2" height="8" rx="0.6" fill="currentColor" />
              <rect x="7.3" y="2" width="2.2" height="8" rx="0.6" fill="currentColor" />
            </svg>
          </button>
        )}
        {/* The tour's timer. Its end moves the tour on, so pausing the animation pauses the tour. */}
        {touring && seen && (
          <span
            key={slug}
            aria-hidden
            onAnimationEnd={next}
            className="absolute inset-x-0 bottom-0 h-px origin-left bg-cool/60"
            style={{ animation: `cycle ${CYCLE_MS}ms linear both`, animationPlayState: running ? "running" : "paused" }}
          />
        )}
      </div>

      <div className="px-6 pt-7 pb-5">
        <p className="text-[0.9375rem] text-muted">Any user can connect after</p>
        <Reading value={formatRange(p.prod)} live={!auto} className="measured mt-1 text-[clamp(2.75rem,5.6vw,5.25rem)] leading-none tracking-[-0.04em]" />
        <p className="mt-4 text-[0.9375rem] text-muted">
          Works for you in dev after <Reading value={formatRange(p.dev)} live={!auto} className="measured text-cool" />
        </p>

        <div className="relative mt-7 h-3 overflow-hidden rounded-[4px] bg-faint" aria-hidden data-bars data-grown={seen || reduce ? "" : undefined}>
          <Bar from={dl} to={dr} className="bg-cool" />
          <span
            data-bar
            className="absolute top-[5px] left-0 h-0.5 w-full origin-left bg-line-2 transition-transform duration-700 ease-[var(--ease-out-expo)]"
            style={{ transform: `translateX(${dr}%) scaleX(${Math.max(0, pl - dr) / 100})`, transitionDelay: "60ms" }}
          />
          <Bar from={pl} to={pr} className="bg-ink" delay={120} />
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
          {/* Every answer sits in one cell, so the panel is as tall as the longest and never jumps. */}
          <div className="mt-1 grid">
            {providers.map((x) => (
              <p key={x.slug} aria-hidden={x.slug !== p.slug} className={`col-start-1 row-start-1 text-ink-2 transition-opacity duration-300 ${x.slug === p.slug ? "" : "invisible opacity-0"}`}>
                {x.waitingOn}
              </p>
            ))}
          </div>
        </div>
        <Link href={`/guides/${p.slug}`} className="btn">
          Open the {p.label} guide
        </Link>
      </div>
    </div>
  );
}
