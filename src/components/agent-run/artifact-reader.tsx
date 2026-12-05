"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { getArtifact, type Artifact } from "./api";
import { Notice, SignInPrompt, errorFor, useSignedIn } from "./parts";
import { kindWords } from "./words";

// /agent/runs/[id]/artifacts/[artifactId]: a drafted document, readable, copyable and downloadable.
export function ArtifactReader({ runId, artifactId }: { runId: string; artifactId: string }) {
  const signedIn = useSignedIn();
  const [artifact, setArtifact] = useState<Artifact | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);

  useEffect(() => {
    if (signedIn !== "in") return;
    let live = true;
    getArtifact(runId, artifactId).then((r) => {
      if (!live) return;
      if (r.ok) setArtifact(r.data.artifact);
      else setError({ status: r.status, message: errorFor(r.status, "This document couldn't be loaded. Try again in a minute.") });
    });
    return () => {
      live = false;
    };
  }, [signedIn, runId, artifactId]);

  const back = `/agent/runs/${encodeURIComponent(runId)}`;

  return (
    <main className="mx-auto max-w-3xl px-5 pt-10 pb-24 sm:px-8 lg:pt-14">
      <Link href={back} className="inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-ink">
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M7.5 2.5L4 6l3.5 3.5" />
        </svg>
        Back to the run
      </Link>
      {signedIn === "out" || error?.status === 401 ? (
        <div className="mt-6">
          <SignInPrompt next={`${back}/artifacts/${encodeURIComponent(artifactId)}`} title="Sign in to read this document" detail="Documents belong to the account whose run drafted them." />
        </div>
      ) : error ? (
        <div className="mt-6">
          <Notice tone="bad">{error.message}</Notice>
        </div>
      ) : !artifact ? (
        <p className="mt-6 text-muted" aria-busy="true">
          Loading the document
        </p>
      ) : (
        <article className="mt-4 flex flex-col gap-6">
          <header className="flex flex-col gap-4 border-b border-line pb-6">
            <p className="text-muted">{kindWords(artifact.kind)}, drafted by the agent. Read it before you use it.</p>
            <h1 className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.1]">{artifact.title}</h1>
            <div className="flex flex-wrap gap-3">
              <CopyButton text={artifact.body} label="Copy" />
              <button type="button" className="btn" onClick={() => download(artifact)}>
                <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M8 2.5v8M4.75 7.5L8 10.75l3.25-3.25M3 13.5h10" />
                </svg>
                Download
              </button>
            </div>
          </header>
          <PlainDoc text={artifact.body} />
        </article>
      )}
    </main>
  );
}

function download(a: Artifact) {
  const md = !a.mime || /markdown|text\/plain/.test(a.mime);
  const ext = a.mime === "text/plain" ? "txt" : md ? "md" : "txt";
  const name = `${a.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "document"}.${ext}`;
  const url = URL.createObjectURL(new Blob([a.body], { type: `${md ? "text/markdown" : "text/plain"};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Markdown-ish, rendered as React text only: headings, lists, fenced code and paragraphs. No HTML
// from the document is ever interpreted, and links stay as plain text.
type Block = { kind: "h"; level: number; text: string } | { kind: "ul" | "ol"; items: string[] } | { kind: "code"; text: string } | { kind: "p"; text: string };

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const body: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) body.push(lines[i]);
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      blocks.push({ kind: "h", level: h[1].length, text: h[2] });
      continue;
    }
    const li = line.match(/^\s*(?:([-*•])|(\d{1,3})[.)])\s+(.*)$/);
    if (li) {
      const kind = li[1] ? "ul" : "ol";
      const last = blocks.at(-1);
      if (last && last.kind === kind) last.items.push(li[3]);
      else blocks.push({ kind, items: [li[3]] });
      continue;
    }
    if (!line.trim()) {
      blocks.push({ kind: "p", text: "" });
      continue;
    }
    const last = blocks.at(-1);
    if (last && last.kind === "p" && last.text) last.text += `\n${line}`;
    else blocks.push({ kind: "p", text: line });
  }
  return blocks.filter((b) => b.kind !== "p" || b.text);
}

// **bold** only; everything else is literal text.
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <strong key={i} className="font-medium text-ink">{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

export function PlainDoc({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-4 text-[1.0625rem] leading-relaxed text-ink-2">
      {parse(text).map((b, i) => {
        if (b.kind === "h") {
          const cls = b.level === 1 ? "text-2xl" : b.level === 2 ? "mt-3 text-xl" : "mt-2 text-lg";
          // The page title is the h1; document headings start one level below it.
          const Tag = (b.level <= 1 ? "h2" : b.level === 2 ? "h3" : "h4") as "h2" | "h3" | "h4";
          return (
            <Tag key={i} className={`${cls} text-ink`}>
              <Inline text={b.text} />
            </Tag>
          );
        }
        if (b.kind === "code")
          return (
            <pre key={i} className="measured overflow-auto rounded-[var(--radius-pill)] border border-line bg-faint p-4 text-sm whitespace-pre-wrap">
              {b.text}
            </pre>
          );
        if (b.kind === "ul" || b.kind === "ol") {
          const List = b.kind;
          return (
            <List key={i} className={`flex flex-col gap-1.5 pl-6 ${b.kind === "ul" ? "list-disc" : "list-decimal"} marker:text-muted`}>
              {b.items.map((it, j) => (
                <li key={j}>
                  <Inline text={it} />
                </li>
              ))}
            </List>
          );
        }
        if (b.kind !== "p") return null;
        return (
          <p key={i} className="whitespace-pre-line">
            <Inline text={b.text} />
          </p>
        );
      })}
    </div>
  );
}
