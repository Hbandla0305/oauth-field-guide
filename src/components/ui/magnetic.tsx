"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Pulls its child a few pixels toward the pointer, on fine pointers only and never with reduced
// motion. Moves a wrapper, so the child's own :active press scale still works.
export function Magnetic({ children, strength = 5 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ok = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!ok.matches) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 2 * strength;
      const y = ((e.clientY - r.top) / r.height - 0.5) * 2 * strength;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.transition = "transform 120ms ease-out";
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      el.style.transition = "transform 420ms cubic-bezier(0.16, 1, 0.3, 1)";
      el.style.transform = "";
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [strength]);

  return (
    <span ref={ref} className="inline-flex will-change-transform">
      {children}
    </span>
  );
}
