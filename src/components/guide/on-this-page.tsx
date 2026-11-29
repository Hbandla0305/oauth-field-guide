"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Reading } from "../ui/reading";

type Item = { id: string; label: string; count?: number };

const EASE = [0.16, 1, 0.3, 1] as const;
const pad = (n: number) => String(n).padStart(2, "0");

// Which section is in view: the first one crossing the band from 20% to 45% down the screen.
function useActiveSection(items: Item[]) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = items.find((i) => seen.get(i.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-20% 0px -55% 0px" },
    );
    for (const i of items) {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [items]);
  return active;
}

// The guide's table of contents. Tracks which section is in view; a marker slides to it and the
// section counter rolls to its number. `top` clears any fixed bar above it.
export function OnThisPage({ items, top = "top-6" }: { items: Item[]; top?: string }) {
  const active = useActiveSection(items);
  const n = Math.max(0, items.findIndex((i) => i.id === active)) + 1;

  return (
    <nav aria-label="On this page" className={`sticky ${top}`}>
      <p className="flex items-baseline justify-between gap-3 text-sm text-muted">
        On this page
        <span className="measured text-xs" aria-hidden>
          <Reading value={pad(n)} className="text-ink-2" />
          <span className="px-0.5">/</span>
          {pad(items.length)}
        </span>
      </p>
      <ul className="mt-3 border-l border-line">
        {items.map((i) => (
          <li key={i.id} className="relative">
            {active === i.id && <motion.span layoutId="toc-marker" className="absolute top-0 -left-px h-full w-0.5 bg-ink" transition={{ duration: 0.25, ease: EASE }} aria-hidden />}
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "location" : undefined}
              className={`flex min-h-9 items-center justify-between gap-3 pl-4 text-[0.9375rem] transition-colors ${active === i.id ? "text-ink" : "text-muted hover:text-ink"}`}
            >
              {i.label}
              {i.count !== undefined && <span className="measured text-xs text-muted">{i.count}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// The same list folded into a small "Jump to" menu, for screens too narrow for the side column.
// It sticks just under the guide's mini-bar; the label rolls to the section you are reading.
export function JumpTo({ items, className }: { items: Item[]; className?: string }) {
  const active = useActiveSection(items);
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const n = Math.max(0, items.findIndex((i) => i.id === active));
  const current = items[n];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const links = [...(ref.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
      const at = links.indexOf(document.activeElement as HTMLAnchorElement);
      const next = e.key === "ArrowDown" ? (at + 1) % links.length : (at - 1 + links.length) % links.length;
      links[next]?.focus();
      e.preventDefault();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className ?? ""}`}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-10 items-center gap-2 rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 text-sm shadow-sm hover:border-ink"
      >
        <span className="text-muted">Jump to</span>
        <span className="measured text-xs text-muted" aria-hidden>
          <Reading value={pad(n + 1)} />
        </span>
        <Reading value={current?.label ?? ""} className="font-medium" />
        <svg viewBox="0 0 20 20" className={`size-4 shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.nav
            id={id}
            aria-label="On this page"
            className="absolute top-full right-0 z-20 mt-2 w-64 origin-top-right rounded-[var(--radius-card)] border border-line bg-surface p-1 shadow-lg"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -2 }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 34, mass: 0.7 }}
          >
            <ul>
              {items.map((i, k) => (
                <li key={i.id}>
                  <a
                    href={`#${i.id}`}
                    aria-current={active === i.id ? "location" : undefined}
                    onClick={() => setOpen(false)}
                    className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-[0.9375rem] hover:bg-faint focus-visible:bg-faint ${active === i.id ? "text-ink" : "text-muted"}`}
                  >
                    <span className="measured w-5 text-xs text-muted">{pad(k + 1)}</span>
                    <span className="flex-1">{i.label}</span>
                    {i.count !== undefined && <span className="measured text-xs text-muted">{i.count}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
