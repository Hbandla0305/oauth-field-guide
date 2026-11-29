"use client";

// The sign-in / create-account switch. The sliding background is adapted from Motion Primitives'
// AnimatedBackground (MIT, (c) Julien Thibeaut,
// https://github.com/ibelick/motion-primitives/blob/main/components/core/animated-background.tsx):
// one shared layoutId pill that moves between options. Changed: the options are real links (the mode
// lives in the URL), the pill moves the moment you click rather than after the server answers, and
// reduced motion drops the slide.
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";

export type Mode = "signin" | "signup";

export function ModeToggle({ mode, hrefs }: { mode: Mode; hrefs: Record<Mode, string> }) {
  const reduce = useReducedMotion();
  const id = useId();
  const [picked, setPicked] = useState<{ from: Mode; to: Mode } | null>(null);
  // An optimistic pick holds only until the server's mode changes.
  const active = picked && picked.from === mode ? picked.to : mode;

  return (
    <nav aria-label="Sign in or create an account" className="grid grid-cols-2 rounded-[var(--radius-pill)] border border-line bg-faint p-1 text-[0.9375rem]">
      {(["signin", "signup"] as const).map((m) => {
        const on = m === active;
        return (
          <Link
            key={m}
            href={hrefs[m]}
            replace
            scroll={false}
            onClick={() => setPicked({ from: mode, to: m })}
            aria-current={m === mode ? "page" : undefined}
            className={`relative flex min-h-10 items-center justify-center rounded-[4px] px-3 transition-colors duration-200 ${on ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {on && (
              <motion.span
                layoutId={`mode-pill-${id}`}
                aria-hidden
                className="absolute inset-0 rounded-[4px] bg-surface shadow-[0_0_0_1px_var(--c-line),0_1px_2px_color-mix(in_oklab,var(--c-ink)_8%,transparent)]"
                transition={reduce ? { duration: 0 } : { duration: 0.24, ease: [0.65, 0, 0.35, 1] }}
              />
            )}
            <span className="relative">{m === "signup" ? "Create account" : "Sign in"}</span>
          </Link>
        );
      })}
    </nav>
  );
}
