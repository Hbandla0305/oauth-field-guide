"use client";

// Adapted from Magic UI's NumberTicker (github.com/magicuidesign/magicui, MIT, © Magic UI).
// Changes: the server HTML carries the real final value (no "0" for crawlers or without JS); the
// count is an ease-out tween over 700ms instead of a spring (no overshoot on a price); it runs once,
// when first on screen, and not at all under reduced motion; formatting is Intl with a prefix and
// suffix, and only the final value is in the accessible name.
import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export function NumberTicker({ value, decimals = 0, prefix = "", suffix = "", delay = 0, className }: { value: number; decimals?: number; prefix?: string; suffix?: string; delay?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const fmt = (n: number) => `${prefix}${new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)}${suffix}`;

  useEffect(() => {
    const el = ref.current;
    if (!inView || reduce || !el) return;
    const controls = animate(0, value, { duration: 0.7, delay, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => (el.textContent = fmt(v)) });
    return () => controls.stop();
    // fmt is rebuilt each render from the same props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduce, value, delay]);

  return (
    <span className={`measured inline-block tabular-nums ${className ?? ""}`}>
      <span ref={ref} aria-hidden style={{ minWidth: `${fmt(value).length}ch`, display: "inline-block" }}>
        {fmt(value)}
      </span>
      <span className="sr-only">{fmt(value)}</span>
    </span>
  );
}
