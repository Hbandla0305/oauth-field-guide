"use client";

import { motion, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import type { Difficulty } from "@/lib/guide-schema";
import { DifficultyBadge } from "../difficulty";
import { AiLabel } from "./ai-label";

// A slim bar that slides down once the verdict panel has scrolled off the top, so the answer
// (difficulty and both waits) and the one primary action stay in reach while reading. A 2px line
// along its bottom edge shows how far through the article you are. On tablets it also carries the
// "Jump to" menu (`jump`), since the side list is hidden there. It sits under the chat panel,
// page tour and command palette (all higher layers), and is inert while hidden.
export function StickyBar({
  watchId,
  articleId,
  name,
  difficulty,
  dev,
  prod,
  drafting,
  onPaperwork,
  jump,
}: {
  jump?: ReactNode;
  watchId: string;
  articleId: string;
  name: string;
  difficulty: Difficulty;
  dev: string;
  prod: string;
  drafting: boolean;
  onPaperwork: () => void;
}) {
  const [shown, setShown] = useState(false);
  const reduce = useReducedMotion();
  const progress = useMotionValue(0);

  // Shown only while the verdict is above the viewport; scrolling back up to it hides the bar.
  useEffect(() => {
    const el = document.getElementById(watchId);
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShown(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [watchId]);

  // Scroll-linked, so it writes straight to a motion value: no re-render per scroll event.
  useEffect(() => {
    const el = document.getElementById(articleId);
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight * 0.6;
      progress.set(Math.min(1, Math.max(0, -r.top / Math.max(1, span))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [articleId, progress]);

  return (
    <motion.div
      className="fixed inset-x-0 top-0 z-30 border-b border-line bg-surface"
      initial={false}
      animate={shown ? { y: 0, opacity: 1 } : { y: "-110%", opacity: reduce ? 0 : 1 }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 40, mass: 0.8 }}
      inert={!shown}
      aria-hidden={!shown}
    >
      <div className="mx-auto flex h-14 max-w-[1360px] items-center gap-3 px-4 sm:gap-5 sm:px-8">
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2.5">
            <span className="truncate font-medium">{name}</span>
            <span className="shrink-0 scale-90 max-sm:origin-left">
              <DifficultyBadge difficulty={difficulty} />
            </span>
          </p>
          {/* Below desktop the waits drop to a second line (phones keep only the any-user wait). */}
          <p className="truncate text-xs text-muted lg:hidden">
            <span className="max-md:hidden">
              dev <span className="measured text-cool">{dev}</span>
              <span className="px-1.5">·</span>
            </span>
            any user <span className="measured text-ink-2">{prod}</span>
          </p>
        </div>
        {jump && <div className="hidden shrink-0 md:block lg:hidden">{jump}</div>}
        <dl className="hidden shrink-0 items-baseline gap-5 text-sm lg:flex">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted">dev</dt>
            <dd className="measured text-cool">{dev}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted">any user</dt>
            <dd className="measured">{prod}</dd>
          </div>
        </dl>
        <button type="button" onClick={onPaperwork} aria-busy={drafting} className={`btn !min-h-10 shrink-0 !px-3.5 !text-sm sm:!px-4 ${drafting ? "" : "btn-primary"}`}>
          <AiLabel drafting={drafting}>Have AI do the paperwork</AiLabel>
        </button>
      </div>
      <motion.div aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-person" style={{ scaleX: progress }} />
    </motion.div>
  );
}
