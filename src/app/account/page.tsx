import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { accountsLive, getSession } from "@/lib/auth";
import { BYOK_PRICE, PRICES, SKIP_MESSAGES, balance, creditLabel, signupSkipReason } from "@/lib/credits";
import { listKeys, runnableProviders, vaultConfigured, PROVIDER_NAMES, type KeyListing, type KeyProvider } from "@/lib/key-vault";
import { KeysPanel } from "@/components/account/keys-panel";
import { DeleteAccount } from "@/components/account/delete-account";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false },
};

// Reads the session cookie and the database per request.
export const dynamic = "force-dynamic";

const PRICE_ROWS: [label: string, credits: number][] = [
  ["A question about a guide", PRICES.question],
  ["Draft a document", PRICES.draft],
  ["Review pack", PRICES.pack],
  ["Research a new app", PRICES.research],
  ["Anything, on your own key", BYOK_PRICE],
];

export default async function AccountPage() {
  if (!accountsLive()) notFound();
  const session = await getSession();
  if (!session) redirect("/signin?next=/account");
  const userId = session.user.id;
  const vault = vaultConfigured();

  const [credits, skipped, keys, runnable] = await Promise.all([
    balance(userId).catch(() => null),
    signupSkipReason(userId).catch(() => null),
    vault ? listKeys(userId).catch((): KeyListing[] | null => null) : Promise.resolve<KeyListing[]>([]),
    vault ? runnableProviders(userId).catch((): KeyProvider[] => []) : Promise.resolve<KeyProvider[]>([]),
  ]);
  const using = runnable.map((p) => PROVIDER_NAMES[p]).join(" and ");

  return (
    <main className="mx-auto max-w-3xl px-5 py-16 sm:px-8">
      <h1 className="text-4xl tracking-tight">Your account</h1>
      <p className="mt-3 text-lg text-muted">
        Signed in as <span className="text-ink">{session.user.email}</span>
      </p>

      <section aria-labelledby="credits-title" className="mt-12">
        <h2 id="credits-title" className="text-2xl">
          Credits
        </h2>
        <div className="panels mt-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="p-5">
            <p className="text-sm text-muted">Balance</p>
            {credits === null ? (
              <p className="mt-2 text-muted">Your balance is unavailable right now.</p>
            ) : (
              <p className="mt-1 flex items-baseline gap-2">
                <span className="measured text-5xl text-ink">{credits}</span>
                <span className="text-muted">{credits === 1 ? "credit" : "credits"}</span>
              </p>
            )}
            {using ? (
              <p className="mt-4 rounded-[var(--radius-pill)] bg-cool-soft px-3 py-2 text-sm text-cool">Using your {using} {runnable.length > 1 ? "keys" : "key"}. AI actions cost 0 credits.</p>
            ) : skipped && (credits ?? 0) <= 0 ? (
              <p className="mt-4 rounded-[var(--radius-pill)] bg-accent-soft px-3 py-2 text-sm text-ink">{SKIP_MESSAGES[skipped]}</p>
            ) : null}
          </div>
          <div className="p-5">
            <p className="text-sm text-muted">What each AI action costs</p>
            <table className="mt-2 w-full text-[0.9375rem]">
              <caption className="sr-only">Credit prices</caption>
              <tbody>
                {PRICE_ROWS.map(([label, n]) => (
                  <tr key={label} className="border-b border-line last:border-0">
                    <th scope="row" className="py-2 pr-4 text-left font-normal text-ink-2">
                      {label}
                    </th>
                    <td className="py-2 text-right tabular-nums text-ink">{creditLabel(n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-labelledby="keys-title" className="mt-14">
        <h2 id="keys-title" className="text-2xl">
          Your API keys
        </h2>
        <p className="mt-2 max-w-[60ch] text-muted">
          Add your own AI key and every AI action runs on it, for 0 credits. We test each key with a read-only call when you save it, store it encrypted, and never show it again. OpenAI, Anthropic and Groq keys work today.
        </p>
        {!vault ? (
          <p className="mt-4 rounded-[var(--radius-pill)] border border-line bg-surface px-4 py-3 text-[0.9375rem] text-muted">Saving your own key isn&rsquo;t available yet.</p>
        ) : keys === null ? (
          <p className="mt-4 rounded-[var(--radius-pill)] border border-line bg-surface px-4 py-3 text-[0.9375rem] text-muted">Your keys are unavailable right now. Try again in a minute.</p>
        ) : (
          <KeysPanel initial={keys} />
        )}
      </section>

      <section aria-labelledby="delete-title" className="mt-14">
        <h2 id="delete-title" className="text-2xl">
          Delete my account
        </h2>
        <DeleteAccount />
      </section>
    </main>
  );
}
