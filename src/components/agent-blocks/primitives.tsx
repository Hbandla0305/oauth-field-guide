"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

/*
  Three small primitives, adapted and restyled to the Console tokens.

  Beam: after Magic UI's Animated Beam (github.com/magicuidesign/magicui, MIT, (c) Magic UI).
  The original measures two elements and slides a gradient along a curve between them. Here the
  route is fixed geometry on the composition's own grid (no measuring, no ResizeObserver), so the
  head travels by stroke-dashoffset along orthogonal routes, on the same ease-out-expo curve, with
  a faint tail standing in for the gradient's fade.

  SvgBorderBeam: after Magic UI's Border Beam (MIT). The original moves a gradient square along
  offset-path rect(); this draws one short dash around an SVG rect by stroke-dashoffset instead,
  which works in every current browser and pauses with animation-play-state. (The one-pass card
  beam used on sign-in and pricing is the offset-path version, in components/ui/border-beam.tsx.)

  Tilt: after Motion Primitives' Tilt (github.com/ibelick/motion-primitives, MIT, (c) 2024
  ibelick). Same spring-driven rotateX/rotateY from the pointer position, capped to a few degrees
  and only on fine pointers without reduced motion.
*/

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

// A pulse from the start of `d` to its end: the trace draws, a bright head runs ahead of a tail.
export function Beam({ d, duration = 1.05 }: { d: string; duration?: number }) {
  const t = { duration, ease: EASE_OUT_EXPO };
  return (
    <g className="ab-beam" aria-hidden>
      <motion.path d={d} pathLength={1} className="ab-beam-trace" initial={{ strokeDashoffset: 1 }} animate={{ strokeDashoffset: 0 }} transition={t} />
      <motion.path d={d} pathLength={1} className="ab-beam-tail" initial={{ strokeDashoffset: 0.2 }} animate={{ strokeDashoffset: -1 }} transition={t} />
      <motion.path d={d} pathLength={1} className="ab-beam-head" initial={{ strokeDashoffset: 0.05 }} animate={{ strokeDashoffset: -1 }} transition={t} />
    </g>
  );
}

// A short light that runs around the active block's edge.
export function SvgBorderBeam() {
  return (
    <svg className="ab-border-beam" aria-hidden preserveAspectRatio="none">
      <rect x="0" y="0" width="100%" height="100%" rx="7" pathLength={1} />
    </svg>
  );
}

function useFinePointer() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const on = () => setOk(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return ok;
}

export function Tilt({ children, factor = 5, className }: { children: ReactNode; factor?: number; className?: string }) {
  const fine = useFinePointer();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const spring = { stiffness: 260, damping: 26, mass: 0.6 };
  const xs = useSpring(x, spring);
  const ys = useSpring(y, spring);
  const rx = useTransform(ys, [-0.5, 0.5], [factor, -factor]);
  const ry = useTransform(xs, [-0.5, 0.5], [-factor, factor]);
  const transform = useMotionTemplate`perspective(700px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  return (
    <motion.span
      className={className}
      style={fine ? { transform } : undefined}
      onPointerMove={(e) => {
        if (!fine) return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width - 0.5);
        y.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.span>
  );
}
