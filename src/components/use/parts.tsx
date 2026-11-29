import type { ReactNode } from "react";
import { CopyButton } from "@/components/ui/copy-button";

// Building blocks for /use. Server-rendered; only the copy button runs on the client.

// Something to paste: a command, a URL or a config file, with its copy button. One-line commands
// wrap; config files keep their indentation and scroll.
export function Command({ text, label, copyLabel, tall }: { text: string; label?: ReactNode; copyLabel?: string; tall?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      {label && <p className="text-[0.9375rem] text-muted">{label}</p>}
      <div className="flex flex-col items-start gap-2 sm:flex-row">
        <pre
          className={`measured w-full min-w-0 flex-1 overflow-auto rounded-[var(--radius-pill)] border border-line bg-paper px-5 py-3.5 text-sm leading-relaxed ${text.includes("\n") ? "" : "whitespace-pre-wrap [overflow-wrap:anywhere]"} ${tall ? "max-h-[26rem]" : ""}`}
        >
          {text}
        </pre>
        <CopyButton text={text} label={copyLabel} className="shrink-0" />
      </div>
    </div>
  );
}

// Numbered steps a person does.
export function Steps({ items, start = 1 }: { items: ReactNode[]; start?: number }) {
  return (
    <ol className="flex flex-col gap-4" start={start}>
      {items.map((item, i) => (
        <li key={i} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
          <span className="measured pt-px text-muted">{start + i}</span>
          <span className="leading-relaxed">{item}</span>
        </li>
      ))}
    </ol>
  );
}

// What the assistant or the bot does once you're set up: the instrument, so cool blue.
export function Machine({ children }: { children: ReactNode }) {
  return <p className="border-l-2 border-cool pl-4 leading-relaxed text-ink-2">{children}</p>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="measured rounded-[4px] whitespace-nowrap bg-faint px-1.5 py-0.5 text-[0.875em]">{children}</code>;
}

export function Panel({ title, intro, steps, aside }: { title: string; intro: ReactNode; steps: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h3 className="text-[1.625rem] leading-tight">{title}</h3>
          <div className="max-w-[60ch] text-ink-2">{intro}</div>
        </div>
        {steps}
      </div>
      <div className="flex min-w-0 flex-col gap-6">{aside}</div>
    </div>
  );
}

export const link = "underline decoration-line-2 underline-offset-4 hover:text-person";
