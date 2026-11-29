"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { ProviderId } from "@/lib/auth";

const LABEL: Record<ProviderId, string> = { google: "Continue with Google", github: "Continue with GitHub" };
// Google is the primary action: it is the account that carries the sign-up credits.
const ORDER: ProviderId[] = ["google", "github"];

export function SignInButtons({ providers, email, next }: { providers: ProviderId[]; email: boolean; next: string }) {
  const [busy, setBusy] = useState<ProviderId | null>(null);
  const [failed, setFailed] = useState(false);

  async function go(provider: ProviderId) {
    setBusy(provider);
    setFailed(false);
    // Better Auth returns the provider's URL and navigates there (a top-level navigation).
    const { error } = await authClient.signIn.social({ provider, callbackURL: next, errorCallbackURL: "/signin?error=1" });
    if (error) {
      setBusy(null);
      setFailed(true);
    }
  }

  const social = ORDER.filter((p) => providers.includes(p));
  return (
    <div className="mt-8 flex flex-col gap-3">
      {social.map((p, i) => (
        <button key={p} type="button" onClick={() => go(p)} disabled={busy !== null} className={i === 0 ? "btn btn-primary" : "btn"}>
          {busy === p ? "Opening…" : LABEL[p]}
        </button>
      ))}
      {failed && (
        <p role="alert" className="text-[0.9375rem] text-bad">
          Couldn&rsquo;t start sign-in. Please try again.
        </p>
      )}
      {email && social.length > 0 && (
        <p className="my-3 flex items-center gap-3 text-sm text-muted" aria-hidden>
          <span className="h-px flex-1 bg-line" />
          or use your email
          <span className="h-px flex-1 bg-line" />
        </p>
      )}
      {email && <EmailCode next={next} primary={social.length === 0} />}
    </div>
  );
}

// Email sign-in and sign-up in one: ask for the address, send a 6-digit code, check it.
function EmailCode({ next, primary }: { next: string; primary: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email: address.trim(), type: "sign-in" });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many codes requested. Wait a few minutes, then try again." : "Couldn’t send the code. Check the address and try again.");
      return;
    }
    setStep("code");
    setCode("");
    requestAnimationFrame(() => codeRef.current?.focus());
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.emailOtp({ email: address.trim(), otp: code.trim() });
    if (error) {
      setBusy(false);
      setError(error.status === 429 ? "Too many tries. Wait a few minutes, then request a new code." : "That code didn’t work. Check it, or send a new one.");
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === "email" ? (
        <motion.form key="email" onSubmit={send} className="flex flex-col gap-3" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          <label htmlFor="signin-email" className="text-[0.9375rem] text-muted">
            Email
          </label>
          <input
            id="signin-email"
            type="email"
            required
            autoComplete="email"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="you@company.com"
            className="min-h-12 rounded-[var(--radius-pill)] border border-line-2 bg-faint px-4 placeholder:text-muted"
          />
          <button type="submit" disabled={busy || !address.trim()} className={primary ? "btn btn-primary" : "btn"}>
            {busy ? "Sending…" : "Email me a sign-in code"}
          </button>
          {error && (
            <p role="alert" className="text-[0.9375rem] text-bad">
              {error}
            </p>
          )}
        </motion.form>
      ) : (
        <motion.form key="code" onSubmit={verify} className="flex flex-col gap-3" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          <label htmlFor="signin-code" className="text-[0.9375rem] text-muted">
            Code sent to <span className="text-ink">{address.trim()}</span>
          </label>
          <input
            ref={codeRef}
            id="signin-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="measured min-h-14 rounded-[var(--radius-pill)] border border-line-2 bg-faint px-4 text-center text-2xl tracking-[0.4em]"
          />
          <button type="submit" disabled={busy || code.length !== 6} className="btn btn-primary">
            {busy ? "Checking…" : "Sign in"}
          </button>
          {error && (
            <p role="alert" className="text-[0.9375rem] text-bad">
              {error}
            </p>
          )}
          <p className="flex flex-wrap gap-x-4 text-[0.9375rem] text-muted">
            <button type="button" onClick={() => send()} disabled={busy} className="underline decoration-line-2 underline-offset-4 hover:text-ink">
              Send a new code
            </button>
            <button type="button" onClick={() => setStep("email")} className="underline decoration-line-2 underline-offset-4 hover:text-ink">
              Use a different email
            </button>
          </p>
          <p className="text-sm text-muted">The code works once and expires in 10 minutes.</p>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
