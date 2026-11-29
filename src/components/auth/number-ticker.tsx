"use client";

// Adapted from Magic UI's NumberTicker (MIT, (c) Magic UI,
// https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/number-ticker.tsx).
// Changed: the server renders the real value (never a 0 placeholder); the first time it scrolls into
// view it counts up from zero, later changes count from the previous value; a 600ms ease-out tween
// instead of a spring; only the final value is announced; reduced motion shows the value at once.
import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

const fmt = new Intl.NumberFormat("en-US");

export function NumberTicker({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    const from = shown.current ?? 0;
    shown.current = value;
    if (reduce || from === value) {
      el.textContent = fmt.format(value);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = fmt.format(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value, inView, reduce]);

  return (
    <span className={`relative inline-block tabular-nums ${className ?? ""}`}>
      <span ref={ref} aria-hidden>
        {fmt.format(value)}
      </span>
      <span className="sr-only">{fmt.format(value)}</span>
    </span>
  );
}
