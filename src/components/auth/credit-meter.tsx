"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { NumberTicker } from "@/components/ui/number-ticker";

export type PriceRow = { label: string; price: number };

// The live corner of the trust panel: the sign-up credits as a row of pips, stepping through what
// each action spends. Amber is the person's spend. Pauses on hover or focus, has a visible pause
// control (it moves for longer than 5 seconds), and stays still under reduced motion.
export function CreditMeter({ credits, rows }: { credits: number; rows: PriceRow[] }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [paused, setPaused] = useState(false);
  const still = reduce || paused;

  useEffect(() => {
    if (still || hold) return;
    const id = setInterval(() => setI((n) => (n + 1) % rows.length), 2800);
    return () => clearInterval(id);
  }, [still, hold, rows.length]);

  const active = rows[i];
  const left = credits - active.price;

  return (
    <div onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.9375rem] font-medium">What {credits} credits buy</p>
        {!reduce && (
          <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused} className="text-sm text-muted underline decoration-line-2 underline-offset-4 hover:text-ink">
            {paused ? "Play" : "Pause"}
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3" aria-hidden>
        <div className="flex gap-1.5">
          {Array.from({ length: credits }, (_, k) => (
            <span key={k} className="relative block h-3 w-6 overflow-hidden rounded-[3px] border border-line-2 bg-faint">
              <motion.span
                className="absolute inset-0 origin-left bg-accent"
                initial={false}
                animate={{ scaleX: k < active.price ? 1 : 0 }}
                transition={{ duration: reduce ? 0 : 0.45, ease: [0.16, 1, 0.3, 1], delay: reduce ? 0 : k * 0.05 }}
              />
            </span>
          ))}
        </div>
        <span className="measured text-sm text-muted">
          <NumberTicker value={left} /> of {credits} left
        </span>
      </div>

      <ul className="mt-4 flex flex-col text-[0.9375rem]">
        {rows.map((r, k) => {
          const on = k === i && !reduce;
          return (
            <li key={r.label} className="relative flex items-baseline justify-between gap-4 border-t border-line py-2 first:border-t-0">
              <span className={`transition-colors duration-300 ${on ? "text-ink" : "text-muted"}`}>
                <span aria-hidden className={`absolute top-1/2 -left-3 h-4 w-[2px] -translate-y-1/2 rounded-full bg-person transition-opacity duration-300 ${on ? "opacity-100" : "opacity-0"}`} />
                {r.label}
              </span>
              <span className={`measured whitespace-nowrap ${on ? "text-ink" : "text-muted"}`}>
                {r.price} {r.price === 1 ? "credit" : "credits"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
