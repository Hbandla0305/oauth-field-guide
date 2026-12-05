"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { AccountMenu, SignupLink } from "@/components/account-menu";
import { PaletteTrigger, openPalette } from "@/components/ui/command-palette";
import { authClient } from "@/lib/auth-client";
import { PRODUCT, RESOURCES, SIGNUP_HREF, type NavItem } from "./nav";
import { HoverHighlight } from "@/components/ui/hover-highlight";
import { Wordmark } from "./wordmark";

const EASE = [0.16, 1, 0.3, 1] as const;
const EASE_IN = [0.7, 0, 0.84, 0] as const;
// Hover intent (mouse only): a short wait before opening so a pointer passing over the nav doesn't
// flash panels, and a longer grace before closing so a diagonal move into the panel survives.
const OPEN_DELAY = 120;
const CLOSE_DELAY = 260;
type MenuId = "product" | "resources";

const CTA = "inline-flex min-h-10 items-center justify-center rounded-[var(--radius-pill)] bg-accent px-4 text-[0.9375rem] font-medium whitespace-nowrap text-accent-ink transition-colors duration-200 hover:bg-person hover:text-surface";

function isCurrent(pathname: string, item: NavItem) {
  return !item.external && (pathname === item.href || pathname.startsWith(`${item.href}/`));
}

function ItemLink({ item, pathname, onNavigate, dataItem }: { item: NavItem; pathname: string; onNavigate: () => void; dataItem?: boolean }) {
  const current = isCurrent(pathname, item);
  const body = (
    <>
      <span className="flex items-center gap-1.5 font-medium text-ink">
        {item.label}
        {item.external && (
          <svg viewBox="0 0 12 12" className="size-3 text-muted" aria-hidden>
            <path d="M4 2.5h5.5V8M9.5 2.5L3 9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        )}
        {current && <span className="ml-auto size-1.5 rounded-full bg-accent" aria-hidden />}
      </span>
      <span className="text-sm leading-snug text-muted">{item.description}</span>
    </>
  );
  const cls = "group flex flex-col gap-0.5 rounded-[6px] px-3 py-2.5 outline-offset-0";
  const data = dataItem ? { "data-menu-item": "" } : {};
  if (item.external) {
    return (
      <a href={item.href} className={cls} onClick={onNavigate} {...data}>
        {body}
        <span className="sr-only">(opens GitHub)</span>
      </a>
    );
  }
  return (
    <Link href={item.href} className={cls} aria-current={current ? "page" : undefined} onClick={onNavigate} {...data}>
      {body}
    </Link>
  );
}

// A disclosure (button + panel of links), not an ARIA menu: links stay links for screen readers.
// Escape closes and returns focus to the button; arrow keys move between items; Tab away closes.
function NavMenu({ id, label, items, open, setOpen, pathname, footer }: { id: MenuId; label: string; items: NavItem[]; open: boolean; setOpen: (id: MenuId | null) => void; pathname: string; footer?: React.ReactNode }) {
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const focusFirst = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoverOpened = useRef(0);
  const active = items.some((i) => isCurrent(pathname, i));

  useEffect(() => () => clearTimeout(timer.current), []);

  function intent(next: boolean, e: React.PointerEvent) {
    if (e.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        if (next) hoverOpened.current = Date.now();
        setOpen(next ? id : null);
      },
      next ? OPEN_DELAY : CLOSE_DELAY,
    );
  }

  useEffect(() => {
    if (open && focusFirst.current) {
      focusFirst.current = false;
      panel.current?.querySelector<HTMLElement>("[data-menu-item]")?.focus();
    }
  }, [open]);

  function move(delta: number) {
    const links = Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? []);
    if (!links.length) return;
    const at = links.indexOf(document.activeElement as HTMLElement);
    links[(at + delta + links.length) % links.length].focus();
  }

  function onKeyDown(e: ReactKeyboardEvent) {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(null);
      button.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        focusFirst.current = true;
        setOpen(id);
      } else move(1);
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      move(-1);
    }
  }

  return (
    <div
      className="relative"
      onKeyDown={onKeyDown}
      onPointerEnter={(e) => intent(true, e)}
      onPointerLeave={(e) => open && intent(false, e)}
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          clearTimeout(timer.current);
          // A click right after hover opened the panel confirms it rather than closing it.
          setOpen(open && Date.now() - hoverOpened.current > 400 ? null : id);
        }}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 transition-colors duration-150 hover:text-ink ${open || active ? "text-ink" : ""} ${open ? "bg-faint" : ""}`}
      >
        {label}
        <svg viewBox="0 0 12 12" className={`size-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            id={panelId}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.14, ease: EASE_IN } }}
            transition={{ duration: 0.22, ease: EASE }}
            className="absolute top-full left-0 z-40 mt-2 w-[22rem] rounded-[var(--radius-card)] border border-line bg-surface p-1.5 shadow-[0_12px_32px_-16px_rgb(0_0_0/0.25)]"
          >
            <HoverHighlight
              items={items}
              getKey={(item) => item.href}
              className="flex flex-col"
              render={(item, i) => (
                <motion.div initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i, duration: 0.22, ease: EASE }}>
                  <ItemLink item={item} pathname={pathname} onNavigate={() => setOpen(null)} dataItem />
                </motion.div>
              )}
            />
            {footer && <div className="mt-1.5 border-t border-line px-3 pt-2.5 pb-1.5 text-sm text-muted">{footer}</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Kbd() {
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);
  return <kbd className="rounded border border-line px-1.5 font-sans text-xs">{mac ? "⌘K" : "Ctrl K"}</kbd>;
}

// Full-screen sheet for small screens: focus is trapped inside, the page behind can't scroll, and
// Escape or the close button returns focus to the menu button.
function MobileSheet({ open, onClose, pathname, signupLabel }: { open: boolean; onClose: () => void; pathname: string; signupLabel: string }) {
  const sheet = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const { data, isPending } = authClient.useSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !sheet.current) return;
      const focusables = Array.from(sheet.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!sheet.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = before;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;
  const user = data?.user;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            ref={sheet}
            id="site-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.27, ease: EASE_IN } }}
            transition={{ duration: 0.42, ease: EASE }}
            className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-paper"
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
              <Wordmark onClick={onClose} />
              <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-pill)] border border-line px-3 text-[0.9375rem] text-ink">
                Close
                <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
                  <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <motion.div
              initial="hidden"
              animate="shown"
              variants={{ shown: { transition: { staggerChildren: 0.05, delayChildren: 0.08 } } }}
              className="flex flex-1 flex-col gap-8 px-5 pt-6 pb-10"
            >
              <motion.div variants={SHEET_ITEM}>
                <button
                  ref={first}
                  type="button"
                  onClick={() => {
                    onClose();
                    openPalette();
                  }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-[var(--radius-pill)] border border-line bg-surface px-4 text-left text-muted"
                >
                  <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
                    <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  Search 110+ providers
                </button>
              </motion.div>
              {[
                { title: "Product", items: PRODUCT },
                { title: "Resources", items: RESOURCES },
              ].map((group) => (
                <motion.section key={group.title} variants={SHEET_ITEM} aria-label={group.title} className="flex flex-col gap-1">
                  <h2 className="px-3 pb-1 text-sm font-medium tracking-normal text-muted">{group.title}</h2>
                  <HoverHighlight items={group.items} getKey={(item) => item.href} className="flex flex-col" render={(item) => <ItemLink item={item} pathname={pathname} onNavigate={onClose} />} />
                </motion.section>
              ))}
              <motion.div variants={SHEET_ITEM} className="mt-auto flex flex-col gap-3 border-t border-line pt-6">
                {user ? (
                  <>
                    <Link href="/agent/runs" onClick={onClose} className="btn w-full">
                      Your agent runs
                    </Link>
                    <Link href="/account" onClick={onClose} className="btn w-full">
                      Your account
                    </Link>
                  </>
                ) : (
                  <>
                    <SignupLink href={SIGNUP_HREF} onClick={onClose} className="btn btn-primary w-full">
                      {signupLabel}
                    </SignupLink>
                    {!isPending && (
                      <Link href="/signin" onClick={onClose} className="btn w-full">
                        Sign in
                      </Link>
                    )}
                  </>
                )}
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}

const SHEET_ITEM = { hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE } } };

export function SiteHeader({ signupLabel }: { signupLabel: string }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState<MenuId | null>(null);
  const [sheet, setSheet] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const sheetButton = useRef<HTMLButtonElement>(null);

  // A route change closes everything.
  useEffect(() => {
    setMenu(null);
    setSheet(false);
  }, [pathname]);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // Click outside closes an open menu; Escape anywhere closes it too.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!nav.current?.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const closeSheet = useCallback(() => {
    setSheet(false);
    sheetButton.current?.focus();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <header
        className={`sticky top-0 z-20 border-b bg-[color-mix(in_oklab,var(--c-paper)_86%,transparent)] backdrop-blur-md backdrop-saturate-150 transition-colors duration-300 ${scrolled ? "border-line" : "border-transparent"}`}
      >
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <Wordmark />
            <nav ref={nav} aria-label="Main" className="hidden items-center gap-0.5 text-[0.9375rem] text-muted lg:flex">
              <NavMenu
                id="product"
                label="Product"
                items={PRODUCT}
                open={menu === "product"}
                setOpen={setMenu}
                pathname={pathname}
                footer={
                  <span className="flex items-center gap-2">
                    <Kbd /> searches every guide from any page
                  </span>
                }
              />
              <NavMenu id="resources" label="Resources" items={RESOURCES} open={menu === "resources"} setOpen={setMenu} pathname={pathname} />
              <Link href="/pricing" aria-current={pathname === "/pricing" ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-[var(--radius-pill)] px-3 transition-colors duration-150 hover:text-ink ${pathname === "/pricing" ? "text-ink" : ""}`}>
                Pricing
              </Link>
            </nav>
          </div>
          <div className="flex min-w-0 items-center gap-3 text-[0.9375rem] text-muted sm:gap-4">
            <PaletteTrigger />
            <span className="hidden lg:contents">
              <AccountMenu />
              <SignupLink href={SIGNUP_HREF} className={CTA}>
                {signupLabel}
              </SignupLink>
            </span>
            <button
              ref={sheetButton}
              type="button"
              aria-expanded={sheet}
              aria-controls="site-sheet"
              onClick={() => setSheet(true)}
              className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-pill)] border border-line bg-surface px-3 text-ink lg:hidden"
            >
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
                <path d="M2.5 5h11M2.5 11h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              Menu
            </button>
          </div>
        </div>
      </header>
      <MobileSheet open={sheet} onClose={closeSheet} pathname={pathname} signupLabel={signupLabel} />
    </MotionConfig>
  );
}
