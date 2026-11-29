import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { emailSignInEnabled, enabledProviders, getSession } from "@/lib/auth";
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

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getSession()) redirect(next);
  const providers = enabledProviders();
  const email = emailSignInEnabled();

  return (
    <main className="mx-auto max-w-md px-5 py-20 sm:px-8">
      <h1 className="text-4xl tracking-tight">Sign in to OAuth Pilot</h1>
      <p className="mt-3 text-lg text-muted">Keep your checklists and projects in one place, and let the agent work on your apps.</p>
      {params.error && (
        <p role="alert" className="mt-6 rounded-[var(--radius-pill)] border border-line bg-surface px-4 py-3 text-[0.9375rem] text-bad">
          That sign-in didn&rsquo;t go through. Please try again.
        </p>
      )}
      {providers.length || email ? (
        <SignInButtons providers={providers} email={email} next={next} />
      ) : (
        <p className="mt-8 rounded-[var(--radius-pill)] border border-line bg-surface px-4 py-3 text-[0.9375rem] text-muted">
          Sign-in isn&rsquo;t available right now.
        </p>
      )}
      <p className="mt-8 text-[0.9375rem] text-muted">
        Every guide stays free to read without an account. Signing up gives you 5 agent credits.
      </p>
    </main>
  );
}
