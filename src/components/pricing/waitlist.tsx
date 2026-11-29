"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";

// Waitlist for paid options that have no checkout yet. One provider per page reads the signed-in
// user's joined plans once (GET /api/waitlist); each button joins with one POST. "You're on the
// waitlist" only ever shows after the server has confirmed the row exists.

type Status = "idle" | "loading" | "ready" | "closed" | "error";
type Ctx = {
  signedIn: boolean;
  status: Status;
  joined: ReadonlySet<string>;
  join: (plan: string) => Promise<"joined" | "closed" | "error" | "signin">;
};

const WaitlistContext = createContext<Ctx | null>(null);

export function WaitlistProvider({ children }: { children: ReactNode }) {
  const { data } = authClient.useSession();
  const userId = data?.user?.id ?? null;
  const [status, setStatus] = useState<Status>("idle");
  const [joined, setJoined] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (!userId) return;
    let live = true;
    setStatus("loading");
    fetch("/api/waitlist", { cache: "no-store" })
      .then(async (r) => {
        if (!live) return;
        if (r.ok) {
          const body = (await r.json()) as { plans?: string[] };
          setJoined(new Set(body.plans ?? []));
          setStatus("ready");
        } else setStatus(r.status === 503 || r.status === 404 ? "closed" : "error");
      })
      .catch(() => live && setStatus("error"));
    return () => {
      live = false;
    };
  }, [userId]);

  const join = useCallback(async (plan: string) => {
    try {
      const r = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan }) });
      if (r.status === 401) return "signin" as const;
      if (r.status === 503 || r.status === 404) {
        setStatus("closed");
        return "closed" as const;
      }
      if (!r.ok) return "error" as const;
      const body = (await r.json()) as { plans?: string[] };
      const plans = new Set(body.plans ?? []);
      setJoined(plans);
      setStatus("ready");
      return plans.has(plan) ? ("joined" as const) : ("error" as const);
    } catch {
      return "error" as const;
    }
  }, []);

  return <WaitlistContext.Provider value={{ signedIn: Boolean(userId), status, joined, join }}>{children}</WaitlistContext.Provider>;
}

export function WaitlistButton({ plan, name, primary }: { plan: string; name: string; primary?: boolean }) {
  const ctx = useContext(WaitlistContext);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const cls = `btn w-full ${primary ? "btn-primary" : ""}`;
  const signIn = `/signin?next=/pricing&intent=waitlist-${plan}`;

  if (!ctx) throw new Error("WaitlistButton needs a WaitlistProvider");
  const { signedIn, status, joined, join } = ctx;
  const done = signedIn && joined.has(plan);

  let control: ReactNode;
  if (!signedIn) {
    // Signed out (or the session is still loading): sign in first, then come back here.
    control = (
      <Link href={signIn} className={cls}>
        Join the waitlist
      </Link>
    );
  } else if (done) {
    control = (
      <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} className="flex min-h-[46px] items-center justify-center gap-2 rounded-[var(--radius-pill)] border border-ok/40 bg-ok-soft px-4 text-center text-[0.9375rem] font-medium text-ok">
        <svg viewBox="0 0 12 12" className="size-3 shrink-0" aria-hidden>
          <path d="M2.5 6.5l2.2 2.2 4.8-5.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        You&rsquo;re on the waitlist for {name}
      </motion.p>
    );
  } else if (status === "closed") {
    control = (
      <button type="button" className="btn w-full" disabled>
        Waitlist isn&rsquo;t open yet
      </button>
    );
  } else {
    control = (
      <button
        type="button"
        className={cls}
        disabled={busy || status === "loading"}
        aria-busy={busy}
        onClick={async () => {
          setBusy(true);
          setProblem(null);
          const result = await join(plan);
          setBusy(false);
          if (result === "signin") window.location.assign(signIn);
          else if (result === "error") setProblem("Couldn't join right now. Try again in a minute.");
        }}
      >
        {busy ? "Joining…" : "Join the waitlist"}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {control}
      <p aria-live="polite" className="sr-only">
        {done ? `You're on the waitlist for ${name}` : status === "closed" && signedIn ? "The waitlist isn't open yet" : ""}
      </p>
      <AnimatePresence>
        {problem && (
          <motion.p role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-bad">
            {problem}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
