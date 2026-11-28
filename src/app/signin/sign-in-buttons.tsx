"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { ProviderId } from "@/lib/auth";

const LABEL: Record<ProviderId, string> = { google: "Continue with Google", github: "Continue with GitHub" };
// Google is the primary action: it is the account that carries the sign-up credits.
const ORDER: ProviderId[] = ["google", "github"];

export function SignInButtons({ providers, next }: { providers: ProviderId[]; next: string }) {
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

  return (
    <div className="mt-8 flex flex-col gap-3">
      {ORDER.filter((p) => providers.includes(p)).map((p) => (
        <button key={p} type="button" onClick={() => go(p)} disabled={busy !== null} className={p === "google" ? "btn btn-primary" : "btn"}>
          {busy === p ? "Opening…" : LABEL[p]}
        </button>
      ))}
      {failed && (
        <p role="alert" className="text-[0.9375rem] text-bad">
          Couldn&rsquo;t start sign-in. Please try again.
        </p>
      )}
    </div>
  );
}
