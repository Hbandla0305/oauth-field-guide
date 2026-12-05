"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

// Header slot: "Sign in" when signed out, a small account menu when signed in. The session is read
// in the browser so every page stays static.
export function AccountMenu() {
  const { data, isPending } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Hold the space while the session loads so the header doesn't jump.
  if (isPending) return <span aria-hidden className="inline-block h-8 w-14" />;

  const user = data?.user;
  if (!user) {
    return (
      <Link href="/signin" className="whitespace-nowrap hover:text-ink">
        Sign in
      </Link>
    );
  }

  const name = user.name || user.email;
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  async function signOut() {
    setOpen(false);
    await authClient.signOut();
    router.refresh();
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${name}`}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-9 items-center gap-2 rounded-[var(--radius-pill)] px-1 hover:text-ink"
      >
        <span className="grid size-7 place-items-center overflow-hidden rounded-full border border-line bg-faint text-sm text-ink">
          {user.image ? (
            // Small remote avatar from Google or GitHub; allowed by img-src in next.config.ts.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt="" width={28} height={28} referrerPolicy="no-referrer" className="size-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <span className="hidden max-w-[12rem] truncate md:inline">{user.name || "Account"}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-60 rounded-[var(--radius-card)] border border-line bg-surface p-1 shadow-sm">
          <p className="truncate px-3 py-2 text-sm text-muted">{user.email}</p>
          <Link href="/account" role="menuitem" onClick={() => setOpen(false)} className="block w-full rounded-[4px] px-3 py-2 text-left text-[0.9375rem] text-ink hover:bg-faint">
            Account
          </Link>
          <Link href="/agent/runs" role="menuitem" onClick={() => setOpen(false)} className="block w-full rounded-[4px] px-3 py-2 text-left text-[0.9375rem] text-ink hover:bg-faint">
            Your agent runs
          </Link>
          <button type="button" role="menuitem" onClick={signOut} className="w-full rounded-[4px] px-3 py-2 text-left text-[0.9375rem] text-ink hover:bg-faint">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

// The amber sign-up action, for signed-out visitors only. Shown while the session loads (most
// visitors are signed out) and removed once a signed-in session arrives.
export function SignupLink({ href, className, children, onClick }: { href: string; className?: string; children: React.ReactNode; onClick?: () => void }) {
  const { data } = authClient.useSession();
  if (data?.user) return null;
  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
