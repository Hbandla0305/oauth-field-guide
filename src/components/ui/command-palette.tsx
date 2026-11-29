"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { GuideSummary } from "@/lib/guides";
import { searchGuides } from "@/lib/search";
import { markStart } from "@/lib/start-intent";
import { formatRange } from "@/lib/format";

const OPEN_EVENT = "oauth-pilot:palette";

export function openPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

// Any button that opens the palette, e.g. the hero's primary action.
export function PaletteButton({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={openPalette} className={className}>
      {children}
    </button>
  );
}

// The nav's search pill. Shows the shortcut for this platform.
export function PaletteTrigger({ className }: { className?: string }) {
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  return (
    // Under `sm` the label is hidden (icon and shortcut only), so the header stays on one line.
    <button
      type="button"
      onClick={openPalette}
      aria-label="Search 110+ providers"
      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--radius-pill)] border border-line bg-surface px-3 text-sm whitespace-nowrap text-muted hover:border-line-2 hover:text-ink sm:gap-3 ${className ?? ""}`}
    >
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
        <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="hidden sm:inline">Search 110+ providers</span>
      <kbd aria-hidden className="rounded border border-line px-1.5 font-sans text-xs">{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

// Jump to any guide from anywhere: ⌘K, Ctrl K or "/". Typos are forgiven; no match offers the
// live agent instead.
export function CommandPalette({ guides }: { guides: GuideSummary[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const results = useMemo(() => searchGuides(guides, query), [guides, query]);
  const research = query.trim().length > 1 && results.length === 0;
  const count = research ? 1 : results.length;

  const show = useCallback(() => {
    setQuery("");
    setActive(0);
    setOpen(true);
  }, []);
  const hide = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      requestAnimationFrame(() => input.current?.focus());
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (dialog.current?.open) hide();
        else show();
      } else if (e.key === "/" && !typing && !dialog.current?.open) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, [show, hide]);

  function go(i: number) {
    hide();
    if (research) {
      markStart(query);
      router.push(`/generate?app=${encodeURIComponent(query.trim())}`);
    } else if (results[i]) {
      router.push(`/guides/${results[i].slug}`);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={hide}
      onClick={(e) => e.target === dialog.current && hide()}
      aria-label="Search providers"
      className="m-0 mx-auto mt-[12vh] w-[min(640px,calc(100%-2rem))] max-w-none bg-transparent p-0 text-ink backdrop:bg-[color-mix(in_oklab,var(--c-faint)_70%,transparent)] backdrop:backdrop-blur-[2px]"
    >
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-[var(--radius-card)] border border-line-2 bg-surface"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-muted" aria-hidden>
                <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                ref={input}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, count - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    go(active);
                  }
                }}
                placeholder="Gmail, Slack, HubSpot…"
                aria-label="Search providers"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={count ? `${listId}-${active}` : undefined}
                className="min-h-14 flex-1 bg-transparent text-lg outline-none placeholder:text-muted"
              />
              <kbd className="rounded border border-line px-1.5 text-xs text-muted">esc</kbd>
            </div>

            <ul id={listId} role="listbox" aria-label="Providers" className="max-h-[50vh] overflow-y-auto p-1.5">
              {research ? (
                <li id={`${listId}-0`} role="option" aria-selected onClick={() => go(0)} className="relative flex cursor-pointer items-center gap-3 rounded-md px-3 py-3">
                  <span className="absolute inset-0 rounded-md bg-cool-soft" aria-hidden />
                  <span className="relative flex-1">
                    Research <strong className="font-medium">{query.trim()}</strong> with the live agent
                  </span>
                  <span className="relative text-sm text-muted">about 2 min</span>
                </li>
              ) : (
                results.map((g, i) => (
                  <li
                    key={g.slug}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(i)}
                    className="relative flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5"
                  >
                    {i === active && <motion.span layoutId="palette-active" className="absolute inset-0 rounded-md bg-faint" transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }} aria-hidden />}
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate">{g.name}</span>
                      <span className="block truncate text-sm text-muted">{g.category}</span>
                    </span>
                    <span className="relative text-right">
                      <span className="measured block text-sm">{formatRange(g.prod)}</span>
                      <span className="block text-xs text-muted">any user</span>
                    </span>
                  </li>
                ))
              )}
            </ul>

            <div className="flex gap-4 border-t border-line px-4 py-2.5 text-xs text-muted">
              <span>
                <kbd className="font-sans">↑ ↓</kbd> to move
              </span>
              <span>
                <kbd className="font-sans">↵</kbd> to open
              </span>
              <span className="ml-auto">{query ? `${results.length} found` : "Most searched first"}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}
