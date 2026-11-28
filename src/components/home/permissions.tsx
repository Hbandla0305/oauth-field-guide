"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Reading } from "@/components/ui/reading";
import { formatRange } from "@/lib/format";

export type PermissionTier = { name: string; time: string; impact: string; tone: "ok" | "person" | "bad" };
export type Permission = { id: string; label: string; tier: number };

const TAG = { ok: "bg-ok-soft text-ok", person: "bg-accent-soft text-person", bad: "bg-bad-soft text-bad" } as const;

// Tick the permissions an app needs; the strictest tier sets the wait. Tiers and times come
// from the Google guide.
export function Permissions({ tiers, permissions, initial }: { tiers: PermissionTier[]; permissions: Permission[]; initial: string[] }) {
  const [on, setOn] = useState<Set<string>>(new Set(initial));
  const worst = Math.max(-1, ...permissions.filter((p) => on.has(p.id)).map((p) => p.tier));
  const verdict = worst < 0 ? null : tiers[worst];

  return (
    <div className="panels md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div role="group" aria-label="Google permissions" className="flex flex-col">
        {permissions.map((p, i) => {
          const sel = on.has(p.id);
          const t = tiers[p.tier];
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={sel}
              onClick={() =>
                setOn((s) => {
                  const n = new Set(s);
                  if (n.has(p.id)) n.delete(p.id);
                  else n.add(p.id);
                  return n;
                })
              }
              className={`flex min-h-16 items-center gap-4 px-6 py-3 text-left transition-colors ${i ? "border-t border-line" : ""} ${sel ? "bg-cool-soft" : "hover:bg-faint"}`}
            >
              <span className={`grid size-[18px] shrink-0 place-items-center rounded-[4px] border-2 transition-colors ${sel ? "border-cool bg-cool text-surface" : "border-line-2"}`} aria-hidden>
                <AnimatePresence initial={false}>
                  {sel && (
                    <motion.svg viewBox="0 0 12 12" className="size-[11px]" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
                      <motion.path d="M2 6.5l2.5 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.2 }} />
                    </motion.svg>
                  )}
                </AnimatePresence>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block">{p.label}</span>
                <span className="measured block text-sm whitespace-nowrap text-muted">{p.id}</span>
              </span>
              <span className={`rounded-[4px] px-2 py-1 text-sm font-medium whitespace-nowrap ${TAG[t.tone]}`}>{t.name}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-3 px-6 py-8" aria-live="polite">
        <p className="text-[0.9375rem] text-muted">Any user can connect after</p>
        <Reading value={verdict ? formatRange(verdict.time) : "Pick one"} className="measured text-[clamp(2.25rem,3.8vw,3.5rem)] leading-none tracking-[-0.04em]" />
        <p className="max-w-[44ch] text-ink-2">{verdict ? verdict.impact : "Your app needs at least one permission."}</p>
      </div>
    </div>
  );
}
