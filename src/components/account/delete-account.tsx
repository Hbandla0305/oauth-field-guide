"use client";

import { useState, useTransition } from "react";
import { deleteAccount } from "@/app/account/actions";
import { authClient } from "@/lib/auth-client";

// Two steps: open the confirmation, then type DELETE. The server deletes the user row (everything
// linked to it cascades) and clears the session cookies; then we leave for the home page. It needs a
// sign-in from the last 15 minutes; otherwise we offer to sign out and back in, returning here.
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reauth, setReauth] = useState(false);
  const [pending, start] = useTransition();

  async function signInAgain() {
    await authClient.signOut().catch(() => {});
    window.location.assign("/signin?next=%2Faccount");
  }

  if (!open) {
    return (
      <div className="mt-3">
        <p className="max-w-[60ch] text-muted">This removes your account and everything tied to it, straight away. It can&rsquo;t be undone. For your safety, it needs a sign-in from the last 15 minutes.</p>
        <button type="button" className="btn mt-4 text-bad" onClick={() => setOpen(true)}>
          Delete my account
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-[var(--radius-card)] border border-bad/40 bg-bad-soft p-5">
      <p className="font-medium text-ink">This permanently deletes:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.9375rem] text-ink-2">
        <li>your account details (name, email, profile picture address)</li>
        <li>your linked Google or GitHub sign-in and its tokens, and your sessions</li>
        <li>your credit balance and its history</li>
        <li>every API key you saved</li>
      </ul>
      <p className="mt-3 text-[0.9375rem] text-ink-2">Guides you asked the agent to research stay public. They hold no account details.</p>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          setReauth(false);
          start(async () => {
            const res = await deleteAccount(typed.trim());
            if (!res.ok) return setError(res.error), setReauth(Boolean(res.reauth));
            await authClient.signOut().catch(() => {});
            window.location.assign("/");
          });
        }}
      >
        <label className="block text-sm">
          <span className="text-ink-2">Type DELETE to confirm</span>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="mt-1 block min-h-11 w-full max-w-xs rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 text-[0.9375rem] text-ink focus:border-ink focus:outline-none"
          />
        </label>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="submit" className="btn border-bad bg-bad text-surface hover:bg-bad" disabled={pending || typed.trim() !== "DELETE"}>
            {pending ? "Deleting…" : "Delete permanently"}
          </button>
          <button type="button" className="btn" disabled={pending} onClick={() => (setOpen(false), setTyped(""), setError(null))}>
            Keep my account
          </button>
        </div>
        {error && (
          <div role="alert" className="mt-3">
            <p className="text-[0.9375rem] text-bad">{error}</p>
            {reauth && (
              <button type="button" className="btn mt-3" onClick={signInAgain}>
                Sign out and sign back in
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
