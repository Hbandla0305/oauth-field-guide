"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AlertIcon, ArrowLeftIcon, CheckIcon, EnvelopeIcon } from "@/components/auth/marks";
import { OtpInput, type OtpHandle } from "@/components/auth/otp-input";
import { ProviderButton, ProviderButtonStyles } from "@/components/auth/provider-button";
import { TransitionPanel } from "@/components/ui/transition-panel";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { authClient } from "@/lib/auth-client";
import type { ProviderId } from "@/lib/auth";

// Google is the primary action: it is the account that carries the sign-up credits.
const ORDER: ProviderId[] = ["google", "github"];
// Wording allowed by each brand: Google permits "Continue with" and "Sign up with".
const label = (p: ProviderId, signup: boolean) => (p === "google" ? (signup ? "Sign up with Google" : "Continue with Google") : "Continue with GitHub");

const RESEND_SECONDS = 45;
const CODE_LENGTH = 6;

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex gap-2 rounded-[var(--radius-pill)] bg-bad-soft px-3 py-2.5 text-[0.9375rem] text-ink">
      <span className="mt-px text-bad">
        <AlertIcon size={18} />
      </span>
      <span>{children}</span>
    </p>
  );
}

export function SignInButtons({ providers, email, next, signup }: { providers: ProviderId[]; email: boolean; next: string; signup: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<ProviderId | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<"start" | "code">("start");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [done, setDone] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<OtpHandle>(null);
  const codeLabel = useId();
  const codeHint = useId();

  const social = ORDER.filter((p) => providers.includes(p));
  const anyBusy = busy !== null || sending || checking;

  // Resend countdown: ticks only while it is running.
  const wait = Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000));
  useEffect(() => {
    if (step !== "code" || wait === 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step, wait]);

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

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setSending(true);
    setError(null);
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email: address.trim(), type: "sign-in" });
    setSending(false);
    if (error) {
      // The per-address limit (src/lib/auth.ts) says so in its message; the per-IP limit doesn't.
      setError(error.status === 429 ? (error.message?.includes("this address") ? error.message : "Too many codes requested. Wait a few minutes, then try again.") : "Couldn’t send the code. Check the address and try again.");
      return;
    }
    const t = Date.now();
    setSentAt(t);
    setNow(t);
    setStep("code");
    setCode("");
    requestAnimationFrame(() => otpRef.current?.focus(0));
  }

  async function verify(value = code) {
    if (checking || done) return;
    if (value.length !== CODE_LENGTH) {
      setError(`Enter all ${CODE_LENGTH} digits of the code.`);
      setErrorKey((k) => k + 1);
      otpRef.current?.focus();
      return;
    }
    setChecking(true);
    setError(null);
    const { error } = await authClient.signIn.emailOtp({ email: address.trim(), otp: value.trim() });
    if (error) {
      setChecking(false);
      setError(error.status === 429 ? "Too many tries. Wait a few minutes, then request a new code." : "That code didn’t work. Check it, or send a new one.");
      setErrorKey((k) => k + 1);
      // Let the shake play over the wrong digits, then clear them for another try.
      setTimeout(() => {
        setCode("");
        otpRef.current?.focus(0);
      }, 420);
      return;
    }
    // The server accepted the code: show it, then go.
    setChecking(false);
    setDone(true);
    router.replace(next);
    router.refresh();
  }

  function changeEmail() {
    setStep("start");
    setError(null);
    setCode("");
    requestAnimationFrame(() => emailRef.current?.focus());
  }

  return (
    <div className="mt-7">
      <ProviderButtonStyles />
      {/* Both steps share one grid cell (TransitionPanel), so the card keeps the height of the taller
          one and nothing below it jumps when the step changes. */}
      <TransitionPanel activeIndex={step === "code" ? 1 : 0}>
        {/* Step 1: pick a way in. */}
        <div className="flex flex-col">
          {social.length > 0 && (
            <div className="flex flex-col gap-3">
              {social.map((p) => (
                <ProviderButton key={p} brand={p} label={label(p, signup)} busy={busy === p} disabled={anyBusy} onClick={() => go(p)} />
              ))}
              {failed && <ErrorNote>Couldn&rsquo;t start sign-in. Please try again.</ErrorNote>}
            </div>
          )}

          {email && social.length > 0 && (
            <p className="my-5 flex items-center gap-3 text-sm text-muted" aria-hidden>
              <span className="h-px flex-1 bg-line" />
              or use your email
              <span className="h-px flex-1 bg-line" />
            </p>
          )}

          {email && (
            <form onSubmit={send} className="flex flex-col gap-3">
              <label htmlFor="signin-email" className="sr-only">
                Email
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
                  <EnvelopeIcon size={18} />
                </span>
                <input
                  ref={emailRef}
                  id="signin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="you@company.com"
                  className="min-h-[46px] w-full rounded-[var(--radius-pill)] border border-line-2 bg-faint pr-4 pl-11 transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted hover:bg-surface focus:border-person focus:bg-surface focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--c-accent)_28%,transparent)] focus:outline-none"
                />
              </div>
              <button type="submit" disabled={anyBusy} aria-busy={sending || undefined} className={social.length === 0 ? "btn btn-primary" : "btn"}>
                {sending ? <TextShimmer>Sending your code…</TextShimmer> : signup ? "Email me a sign-up code" : "Email me a sign-in code"}
              </button>
              {error && step === "start" && <ErrorNote>{error}</ErrorNote>}
            </form>
          )}

          <p className="mt-5 text-sm text-muted">
            By continuing you agree to the{" "}
            <Link href="/terms" className="text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        {/* Step 2: the code. */}
        {email && (
          <div className="flex flex-col">
            <button type="button" onClick={changeEmail} className="-ml-1 inline-flex items-center gap-1.5 self-start rounded px-1 text-sm text-muted hover:text-ink">
              <ArrowLeftIcon />
              Use a different email
            </button>
            <h2 id={codeLabel} className="mt-4 text-xl">
              Check your email
            </h2>
            <p id={codeHint} className="mt-1.5 text-[0.9375rem] text-muted">
              Enter the {CODE_LENGTH}-digit code we sent to <span className="text-ink">{address.trim() || "your address"}</span>. It works once and expires in 10 minutes.
            </p>
            <form
              className="mt-5 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                verify();
              }}
            >
              <OtpInput
                ref={otpRef}
                length={CODE_LENGTH}
                value={code}
                onChange={(v) => {
                  setCode(v);
                  if (error) setError(null);
                }}
                onComplete={verify}
                disabled={checking || done}
                status={done ? "success" : error && step === "code" ? "error" : "idle"}
                errorKey={errorKey}
                labelledBy={codeLabel}
                describedBy={codeHint}
              />
              <button type="submit" disabled={checking || done} aria-busy={checking || done || undefined} className="btn btn-primary">
                {done ? (
                  <span className="inline-flex items-center gap-2">
                    <CheckIcon size={18} />
                    <TextShimmer>Signed in. Taking you back…</TextShimmer>
                  </span>
                ) : checking ? (
                  <TextShimmer>Checking your code…</TextShimmer>
                ) : signup ? (
                  "Create account"
                ) : (
                  "Sign in"
                )}
              </button>
              {error && step === "code" && <ErrorNote>{error}</ErrorNote>}
              <p className="text-center text-sm text-muted" aria-live="off">
                {wait > 0 ? (
                  <>
                    Didn&rsquo;t get it? Send a new code in <span className="measured text-ink">{`${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}`}</span>
                  </>
                ) : (
                  <>
                    Didn&rsquo;t get it?{" "}
                    <button type="button" onClick={() => send()} disabled={sending || checking} className="text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
                      {sending ? <TextShimmer>Sending…</TextShimmer> : "Send a new code"}
                    </button>
                  </>
                )}
              </p>
            </form>
          </div>
        )}
      </TransitionPanel>
    </div>
  );
}
