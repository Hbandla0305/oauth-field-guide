"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export type Counter = { value: number; label: string };

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

// One figure that counts up from zero the first time it scrolls into view. The server HTML holds
// the final value, so no-JS and reduced motion just see the number. Width is reserved in ch, so
// the count never nudges its neighbours.
function Figure({ value, delay }: { value: number; delay: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = fmt(value);
      return;
    }
    if (!inView) {
      // Still below the fold (and hidden by the section reveal): start from zero.
      el.textContent = "0";
      return;
    }
    const controls = animate(0, value, { duration: 1.4, delay, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => (el.textContent = fmt(v)) });
    return () => controls.stop();
  }, [inView, reduce, value, delay]);

  return (
    <span ref={ref} className="measured inline-block text-[clamp(2.25rem,4vw,3.25rem)] leading-none tracking-[-0.04em]" style={{ minWidth: `${fmt(value).length}ch` }}>
      {fmt(value)}
    </span>
  );
}

export function Counters({ items }: { items: Counter[] }) {
  return (
    <dl className="panels grid-cols-2 lg:grid-cols-4">
      {items.map((c, i) => (
        <div key={c.label} data-reveal-item style={{ "--i": i } as React.CSSProperties} className="flex flex-col-reverse justify-end gap-3 px-6 py-7">
          <dt className="max-w-[24ch] text-[0.9375rem] text-muted">{c.label}</dt>
          <dd>
            <Figure value={c.value} delay={i * 0.08} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
