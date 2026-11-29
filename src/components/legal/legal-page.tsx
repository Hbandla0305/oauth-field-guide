import Link from "next/link";
import type { ReactNode } from "react";
import { OnThisPage } from "@/components/guide/on-this-page";

export type LegalSection = { id: string; title: string; body: ReactNode };

// A long legal document: a readable column (about 70ch) with a sticky contents list on wide screens.
export function LegalPage({ title, intro, effective, sections, related }: { title: string; intro: ReactNode; effective: { iso: string; label: string }; sections: LegalSection[]; related: { href: string; label: string } }) {
  const items = sections.map((s) => ({ id: s.id, label: s.title }));
  return (
    <main className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-8">
      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        <aside className="hidden pt-16 lg:block">
          <OnThisPage items={items} />
        </aside>
        <article className="max-w-[70ch] pt-10 sm:pt-14">
          <h1 className="text-[2.25rem] leading-[1.1] font-medium tracking-[-0.025em] sm:text-[2.75rem]">{title}</h1>
          <p className="mt-3 text-[0.9375rem] text-muted">
            Effective <time dateTime={effective.iso}>{effective.label}</time>
          </p>
          <div className="mt-6 space-y-4 text-[1.0625rem] leading-relaxed text-ink-2">{intro}</div>

          <nav aria-label="Contents" className="mt-8 lg:hidden">
            <p className="text-sm text-muted">On this page</p>
            <ol className="mt-2 space-y-1 border-l border-line pl-4 text-[0.9375rem]">
              {items.map((i) => (
                <li key={i.id}>
                  <a href={`#${i.id}`} className="inline-flex min-h-8 items-center text-muted hover:text-ink">
                    {i.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="mt-12 scroll-mt-6 border-t border-line pt-8">
              <h2 id={`${s.id}-h`} className="text-[1.5rem] leading-tight font-medium tracking-[-0.015em]">
                {s.title}
              </h2>
              <div className="mt-4 space-y-4 leading-relaxed text-ink-2">{s.body}</div>
            </section>
          ))}

          <p className="mt-12 border-t border-line pt-8 text-[0.9375rem] text-muted">
            See also the{" "}
            <Link href={related.href} className="underline decoration-line-2 underline-offset-4 hover:text-ink">
              {related.label}
            </Link>
            .
          </p>
        </article>
      </div>
    </main>
  );
}

// An external link, opened in place (policies are worth reading in full).
export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} rel="noopener noreferrer" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
      {children}
    </a>
  );
}

export function Mail() {
  return (
    <a href="mailto:oauthpilot@gmail.com" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
      oauthpilot@gmail.com
    </a>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-muted">{children}</ul>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 text-[1.0625rem] font-medium text-ink">{children}</h3>;
}

export type DataRow = { data: ReactNode; why: ReactNode; where: ReactNode; kept: ReactNode };

// A real table on wide screens; on a phone each row becomes a stacked block with its labels.
export function DataTable({ caption, rows }: { caption: string; rows: DataRow[] }) {
  const cols = [
    ["why", "Why"],
    ["where", "Where it is stored"],
    ["kept", "How long"],
  ] as const;
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface">
      <table className="w-full border-collapse text-left text-[0.9375rem] leading-snug max-sm:block">
        <caption className="sr-only">{caption}</caption>
        <thead className="max-sm:sr-only">
          <tr className="border-b border-line text-sm text-muted">
            <th scope="col" className="w-[24%] px-4 py-3 font-normal">
              Data
            </th>
            {cols.map(([k, label]) => (
              <th key={k} scope="col" className="px-4 py-3 font-normal">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line align-top last:border-b-0 max-sm:block max-sm:py-2">
              <th scope="row" className="px-4 py-3 font-medium text-ink max-sm:block max-sm:pb-1">
                {r.data}
              </th>
              {cols.map(([k, label]) => (
                <td key={k} className="px-4 py-3 text-ink-2 max-sm:block max-sm:py-1">
                  <span className="block text-sm text-muted sm:hidden">{label}</span>
                  {r[k]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
