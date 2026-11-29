"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type ClientPanel = { id: string; label: string; panel: ReactNode };

// Pick a client, see only its setup. Every panel is in the server HTML (hidden until chosen), and
// the choice lives in the URL hash so /use#cursor or an old /use#editors link lands on the right one.
export function ClientSwitcher({ clients, aliases, sectionId }: { clients: ClientPanel[]; aliases: Record<string, string>; sectionId: string }) {
  const [active, setActive] = useState(clients[0].id);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const reduce = useReducedMotion();

  useEffect(() => {
    const fromHash = () => {
      const raw = decodeURIComponent(window.location.hash.slice(1));
      const id = aliases[raw] ?? raw;
      if (!clients.some((c) => c.id === id)) return;
      setActive(id);
      // The hash names a tab, not an element, so the browser can't scroll to it on its own.
      document.getElementById(sectionId)?.scrollIntoView({ block: "start" });
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
    // Props come from the server render and never change; read the hash once, then on each change.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(id: string, focus = false) {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
    if (focus) tabs.current[clients.findIndex((c) => c.id === id)]?.focus();
  }

  function onKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const last = clients.length - 1;
    const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (next === null) return;
    e.preventDefault();
    choose(clients[next].id, true);
  }

  return (
    <div className="panels">
      <div role="tablist" aria-label="Client" className="flex flex-wrap gap-1.5 p-3">
        {clients.map((c, i) => {
          const on = c.id === active;
          return (
            <button
              key={c.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              id={`tab-${c.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`panel-${c.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(c.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`relative min-h-11 rounded-[var(--radius-pill)] px-4 text-[0.9375rem] font-medium transition-colors ${on ? "text-ink" : "text-muted hover:text-ink"}`}
            >
              {on && (
                <motion.span
                  layoutId="client-pill"
                  className="absolute inset-0 rounded-[var(--radius-pill)] border border-cool bg-cool-soft"
                  transition={reduce ? { duration: 0 } : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              <span className="relative">{c.label}</span>
            </button>
          );
        })}
      </div>
      {clients.map((c) => (
        <div key={c.id} id={`panel-${c.id}`} role="tabpanel" aria-labelledby={`tab-${c.id}`} hidden={c.id !== active} className="px-6 py-7 sm:px-8 sm:py-8">
          {c.panel}
        </div>
      ))}
    </div>
  );
}
