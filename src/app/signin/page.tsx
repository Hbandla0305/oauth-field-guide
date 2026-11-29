import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BorderBeam } from "@/components/auth/border-beam";
import { AlertIcon } from "@/components/auth/marks";
import { ModeToggle } from "@/components/auth/mode-toggle";
import { TextEffect } from "@/components/auth/text-effect";
import { TrustPanel } from "@/components/auth/trust-panel";
import { emailSignInEnabled, enabledProviders, getSession } from "@/lib/auth";
import { SIGNUP_CREDITS } from "@/lib/credits";
import { SignInButtons } from "./sign-in-buttons";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

// Reads env and the session cookie per request.
export const dynamic = "force-dynamic";

// Only same-site paths, so the page can't be used to bounce people elsewhere. Browsers strip tabs
// and newlines from URLs ("/\t/evil.com" becomes "//evil.com"), so control characters and
// backslashes are refused outright, and the result must resolve to this origin.
function safeNext(next: string | string[] | undefined): string {
  const n = Array.isArray(next) ? next[0] : next;
  if (!n || !n.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(n)) return "/";
  try {
    const base = "https://same-origin.invalid";
    const u = new URL(n, base);
    return u.origin === base ? `${u.pathname}${u.search}${u.hash}` : "/";
  } catch {
    return "/";
  }
}

// Context other pages can pass as ?intent=. Known values only; anything else is ignored.
const INTENTS = {
  "waitlist-project-pass": "Sign in to join the Project pass waitlist.",
  "research": "Sign in to research a new app.",
  "ask": "Sign in to ask the agent about this guide.",
  "credits": `Sign in to get your ${SIGNUP_CREDITS} free credits.`,
  "api-key": "Sign in to add your own API key.",
} as const;
type Intent = keyof typeof INTENTS;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getSession()) redirect(next);
  const providers = enabledProviders();
  const email = emailSignInEnabled();
  const signup = first(params.mode) === "signup";
  const rawIntent = first(params.intent);
  const intent = rawIntent && Object.hasOwn(INTENTS, rawIntent) ? (rawIntent as Intent) : null;

  // The toggle keeps where you were going and why.
  const hrefFor = (mode: "signin" | "signup") => {
    const q = new URLSearchParams();
    if (mode === "signup") q.set("mode", "signup");
    if (next !== "/") q.set("next", next);
    if (intent) q.set("intent", intent);
    const s = q.toString();
    return s ? `/signin?${s}` : "/signin";
  };

  return (
    <main className="mx-auto grid max-w-6xl items-start gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-16 lg:py-20">
      <section aria-labelledby="signin-heading" className="relative lg:sticky lg:top-8 rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <BorderBeam />
        <ModeToggle mode={signup ? "signup" : "signin"} hrefs={{ signin: hrefFor("signin"), signup: hrefFor("signup") }} />

        {intent && (
          <p className="mt-6 flex items-center gap-2.5 rounded-[var(--radius-pill)] bg-accent-soft px-3.5 py-2.5 text-[0.9375rem] text-ink">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-person" />
            {INTENTS[intent]}
          </p>
        )}

        <h1 id="signin-heading" className="mt-7 text-[2rem] leading-tight tracking-tight sm:text-4xl">
          <TextEffect>{signup ? "Create your account" : "Sign in to OAuth Pilot"}</TextEffect>
        </h1>
        <p className="mt-2.5 text-[0.9375rem] text-muted sm:text-base">
          {signup
            ? `Start with ${SIGNUP_CREDITS} free credits. Your checklists and projects stay with you, and the agent can work on your apps.`
            : "Pick up your checklists and projects, and let the agent work on your apps."}
        </p>

        {params.error && (
          <div role="alert" className="mt-6 flex gap-3 rounded-[var(--radius-pill)] border border-[color-mix(in_oklab,var(--c-bad)_35%,transparent)] bg-bad-soft px-4 py-3 text-[0.9375rem] text-ink">
            <span className="mt-px text-bad">
              <AlertIcon />
            </span>
            <span>That sign-in didn&rsquo;t go through. Please try again.</span>
          </div>
        )}

        {providers.length || email ? (
          <SignInButtons providers={providers} email={email} next={next} signup={signup} />
        ) : (
          <p className="mt-8 rounded-[var(--radius-pill)] border border-line bg-faint px-4 py-3 text-[0.9375rem] text-muted">Sign-in isn&rsquo;t available right now.</p>
        )}

        <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
          {signup ? "Already have an account? " : "New to OAuth Pilot? "}
          <Link href={hrefFor(signup ? "signin" : "signup")} replace scroll={false} className="text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
            {signup ? "Sign in" : "Create an account"}
          </Link>
          .{" "}
          <span className="block pt-1 sm:inline sm:pt-0">Either way works: your account is made the first time you sign in.</span>
        </p>
      </section>

      <TrustPanel providers={providers} email={email} />
    </main>
  );
}
