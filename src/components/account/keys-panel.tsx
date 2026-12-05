"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Mirrors KeyListing in src/lib/key-vault.ts (which is server only, so not imported here).
type Provider = "openai" | "anthropic" | "gemini" | "openrouter" | "groq";
type KeyListing = { provider: Provider; last4: string; status: "verified" | "failed"; verifiedAt: string | null; lastError: string | null };
type Result = { ok: boolean; message: string };

// KEY_STOPPED_MESSAGE in src/lib/key-vault.ts: set when the provider refused the key during an AI action.
const STOPPED = "This key stopped working. Replace it or remove it to use credits.";

const PROVIDERS: { id: Provider; name: string; runnable: boolean }[] = [
  { id: "openai", name: "OpenAI", runnable: true },
  { id: "anthropic", name: "Anthropic", runnable: true },
  { id: "gemini", name: "Gemini", runnable: false },
  { id: "openrouter", name: "OpenRouter", runnable: false },
  { id: "groq", name: "Groq", runnable: true },
];

const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

// The key goes to the server once, in the save request, and is never sent back: the list holds the
// provider, last 4 characters and status only.
export function KeysPanel({ initial }: { initial: KeyListing[] }) {
  const router = useRouter();
  const [keys, setKeys] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<(Result & { provider?: Provider }) | null>(null);
  const [provider, setProvider] = useState<Provider>("openai");
  const [key, setKey] = useState("");

  async function call(url: string, method: "POST" | "DELETE", body: unknown, tag: string, p?: Provider) {
    setBusy(tag);
    setResult(null);
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.keys)) setKeys(data.keys);
      setResult(data.result ?? { ok: false, message: data.error ?? "That didn't work. Try again." });
      if (p) setResult((r) => (r ? { ...r, provider: p } : r));
      router.refresh(); // the credits panel shows whether your key is in use
      return res.ok;
    } catch {
      setResult({ ok: false, message: "The connection dropped. Try again." });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    const ok = await call("/api/keys", "POST", { provider, key }, "save", provider);
    if (ok) setKey("");
  }

  return (
    <div className="mt-5 space-y-5">
      <ul className="panels">
        {PROVIDERS.map((p) => {
          const k = keys.find((x) => x.provider === p.id);
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{p.name}</p>
                {!k ? (
                  <p className="text-sm text-muted">Not added</p>
                ) : (
                  <p className="text-sm">
                    <span className="measured text-ink-2">••••{k.last4}</span>
                    <span className="mx-2 text-line-2" aria-hidden>
                      ·
                    </span>
                    {k.status === "verified" ? (
                      <span className="text-ok">
                        Verified{k.verifiedAt && <span className="measured text-muted"> {date(k.verifiedAt)}</span>}
                      </span>
                    ) : k.lastError === STOPPED ? (
                      <span className="text-bad">Stopped working</span>
                    ) : (
                      <span className="text-bad">Not verified{k.lastError ? `: ${k.lastError}` : ""}</span>
                    )}
                  </p>
                )}
                {k && k.status === "failed" && k.lastError === STOPPED && (
                  <p role="status" className="mt-2 rounded-[var(--radius-pill)] bg-bad-soft px-3 py-2 text-sm text-ink">
                    {STOPPED}
                  </p>
                )}
                {k && k.status === "verified" && !p.runnable && <p className="mt-0.5 text-sm text-muted">Saved. Used once multi-model support ships.</p>}
                {k && k.status === "verified" && p.runnable && <p className="mt-0.5 text-sm text-cool">In use: AI actions cost 0 credits.</p>}
              </div>
              {k && (
                <div className="flex gap-2">
                  <button type="button" className="btn min-h-9 px-3 text-sm" disabled={busy !== null} onClick={() => call(`/api/keys/${p.id}`, "POST", {}, `test-${p.id}`, p.id)}>
                    {busy === `test-${p.id}` ? "Testing…" : "Test again"}
                  </button>
                  <button type="button" className="btn min-h-9 px-3 text-sm" disabled={busy !== null} onClick={() => call(`/api/keys/${p.id}`, "DELETE", {}, `remove-${p.id}`, p.id)}>
                    {busy === `remove-${p.id}` ? "Removing…" : "Remove"}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <form onSubmit={save} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h3 className="text-lg">Add a key</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <label className="block text-sm">
            <span className="text-muted">Provider</span>
            <select value={provider} onChange={(e) => setProvider(e.target.value as Provider)} className="mt-1 block min-h-11 w-full rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 text-[0.9375rem] text-ink">
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-muted">API key</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              maxLength={400}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Paste your key"
              className="mt-1 block min-h-11 w-full rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 font-mono text-[0.9375rem] text-ink focus:border-ink focus:outline-none"
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy !== null || !key.trim()}>
            {busy === "save" ? "Testing the key…" : "Save and test"}
          </button>
          <p className="text-sm text-muted">We make one read-only request to {PROVIDERS.find((p) => p.id === provider)!.name} to check it.</p>
        </div>
      </form>

      {result && (
        <p role="status" className={`rounded-[var(--radius-pill)] px-4 py-3 text-[0.9375rem] ${result.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
          {result.provider && `${PROVIDERS.find((p) => p.id === result.provider)!.name}: `}
          {result.message}
        </p>
      )}
    </div>
  );
}
