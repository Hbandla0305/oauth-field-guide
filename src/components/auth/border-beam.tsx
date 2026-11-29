"use client";

// Adapted from Magic UI's BorderBeam (MIT, (c) Magic UI,
// https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/border-beam.tsx).
// Changed: one pass along the card's edge when the card first appears, then it stops (no endless
// ambient loop), in the person's amber from our tokens; masks written as inline styles; nothing at
// all under reduced motion. Decorative only.
import { motion, useReducedMotion } from "motion/react";

export function BorderBeam({ size = 120, duration = 3.2, delay = 0.4 }: { size?: number; duration?: number; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-px rounded-[inherit] border border-transparent"
      style={{
        mask: "linear-gradient(transparent, transparent) padding-box, linear-gradient(#000, #000) border-box",
        maskComposite: "intersect",
        WebkitMask: "linear-gradient(transparent, transparent) padding-box, linear-gradient(#000, #000) border-box",
        WebkitMaskComposite: "source-in",
      }}
    >
      <motion.div
        className="absolute aspect-square"
        style={{
          width: size,
          offsetPath: `rect(0 auto auto 0 round ${size}px)`,
          background: "linear-gradient(to left, var(--c-accent), color-mix(in oklab, var(--c-accent) 45%, transparent), transparent)",
        }}
        initial={{ offsetDistance: "0%", opacity: 0 }}
        animate={{ offsetDistance: "100%", opacity: [0, 1, 1, 0] }}
        transition={{ duration, delay, ease: [0.45, 0, 0.55, 1], opacity: { duration, delay, times: [0, 0.12, 0.8, 1] } }}
      />
    </div>
  );
}
