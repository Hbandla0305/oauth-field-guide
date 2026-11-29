"use client";

// Adapted from Magic UI's NumberTicker (MIT, (c) Magic UI,
// https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/number-ticker.tsx).
// Changed: the server renders the real value (never a 0 placeholder, for crawlers or without JS);
// the first time it scrolls into view it counts up from zero, later changes count from the previous
// value; an ease-out tween (600ms by default) instead of a spring, so a price never overshoots;
// Intl formatting with optional decimals, prefix and suffix; only the final value is announced;
// reduced motion shows the value at once.
import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export function NumberTicker({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  delay = 0,
  duration = 0.6,
  amount,
  reserveWidth = false,
  className,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  delay?: number;
  duration?: number;
  /** How much of the number must be on screen before it counts (motion's useInView amount). */
  amount?: number;
  /** Hold the final value's width while counting, so neighbours never shift. */
  reserveWidth?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const inView = useInView(ref, { once: true, amount });
  const reduce = useReducedMotion();
  const fmt = (n: number) => `${prefix}${new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)}${suffix}`;

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    // Count from whatever is on screen now: zero the first time, the previous value after that.
    const from = shown.current ?? 0;
    if (reduce || from === value) {
      shown.current = value;
      el.textContent = fmt(value);
      return;
    }
    const controls = animate(from, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = fmt(v);
      },
    });
    return () => controls.stop();
    // fmt is rebuilt each render from the same props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inView, reduce, delay, duration]);

  const final = fmt(value);
  return (
    <span className={`relative inline-block tabular-nums ${className ?? ""}`}>
      <span ref={ref} aria-hidden style={reserveWidth ? { minWidth: `${final.length}ch`, display: "inline-block" } : undefined}>
        {final}
      </span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
