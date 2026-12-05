"use client";

import type { ApprovalPreview, Budget, RunEvent, RunStatus, RunView, Used } from "@/lib/harness/types";
import type { ApiResult, Artifact, CreditsInfo, RunList } from "./api";

/*
  Development-only stand-in for /api/agent/** and /api/credits, loaded only when
  NEXT_PUBLIC_AGENT_MOCK=1. Scripted runs cover every event type and every status:

    demo-running   running, advances one scripted step per call (fails once to show the back-off)
    demo-approval  waiting for approval of an irreversible send (edit, approve or reject)
    demo-question  waiting for an answer to a question, on the user's own AI key
    demo-done      done, with a drafted artifact and one failed tool result
    demo-budget    out of budget, with a partial artifact kept
    demo-failed    failed
    demo-cancelled cancelled
    demo-external  waiting on the provider

  State lives in memory for the tab; a reload starts over.
*/

const BUDGET: Budget = { maxSteps: 12, maxToolCalls: 20, maxUsd: 0.5, maxMinutes: 20, maxCredits: 12 };
const QUOTE = 12;

type Mock = {
  view: RunView;
  steps: RunEvent[][]; // delivered one per advance
  onApprove?: (input: Record<string, unknown> | undefined, edited: boolean) => RunEvent[][];
  onReject?: () => RunEvent[][];
  delay: number;
  failOn?: number; // the advance (1-based) that answers 503 once, to show the back-off
  advances?: number;
};

const runs = new Map<string, Mock>();
const bodies = new Map<string, Artifact>();
let seeded = false;
let counter = 0;

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const used = (steps: number, toolCalls: number, credits: number): Used => ({ steps, toolCalls, usd: credits * 0.03, credits });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function blank(id: string, task: string, slug: string | null, payer: "credits" | "byok", ago: number): RunView {
  return {
    run: { id, status: "queued", task, slug, budget: { ...BUDGET }, used: used(0, 0, 0), payer, createdAt: minutesAgo(ago), finishedAt: null },
    events: [],
    approvals: [],
    artifacts: [],
  };
}

// Applies events to the run the way the harness would, and returns them with their seq.
function apply(m: Mock, events: RunEvent[]): RunView["events"] {
  const v = m.view;
  const out: RunView["events"] = [];
  for (const event of events) {
    const row = { seq: (v.events.at(-1)?.seq ?? 0) + 1, at: new Date().toISOString(), event };
    v.events.push(row);
    out.push(row);
    if (event.type === "status") {
      v.run.status = event.status;
      if (["done", "failed", "cancelled", "out_of_budget"].includes(event.status)) v.run.finishedAt = row.at;
    }
    if (event.type === "budget") v.run.used = event.used;
    if (event.type === "artifact") v.artifacts.push({ id: event.artifactId, kind: event.kind, title: event.title, createdAt: row.at });
  }
  return out;
}

function approval(m: Mock, id: string, tool: string, preview: ApprovalPreview, input: unknown) {
  m.view.approvals.push({ id, tool, preview, input, createdAt: new Date().toISOString() });
  return { type: "approval_requested", approvalId: id, tool, preview } as const;
}

function artifact(id: string, kind: string, title: string, body: string): RunEvent {
  bodies.set(id, { id, kind, title, body, mime: "text/markdown" });
  return { type: "artifact", artifactId: id, kind, title };
}

const status = (s: RunStatus, reason?: string): RunEvent => ({ type: "status", status: s, ...(reason ? { reason } : {}) });

const SCOPE_DOC = `# Why we request gmail.send

## What the app does
Relay drafts replies to customer emails and sends them from the user's own Gmail address after they press Send.

## Why this scope
- gmail.send lets the app send a message the user has written and approved.
- It cannot read the inbox. Reading is handled by the user pasting the thread.
- A narrower scope does not exist for sending on the user's behalf.

## How the data is used
1. The user writes or edits the reply in Relay.
2. The user presses Send. Relay calls messages.send once.
3. Nothing is stored after the message is sent.

## Demo video
The video shows the consent screen, a reply being written, and the Send button being pressed.`;

// The golden run: scope justification for gmail.send.
function goldenSteps(artifactId: string): RunEvent[][] {
  return [
    [
      status("running"),
      {
        type: "plan",
        text: "1. Read the Gmail guide for what gmail.send needs.\n2. Check Google's page on restricted and sensitive scopes.\n3. Draft the justification in the words reviewers look for.\n4. Hand it to you to review.",
      },
      { type: "budget", used: used(1, 0, 1) },
    ],
    [
      { type: "tool_call", tool: "lookup_guide", risk: "read", input: { slug: "google" }, reason: "The guide lists the scope tier and what Google asks for." },
      { type: "tool_result", tool: "lookup_guide", ok: true, summary: "gmail.send is a sensitive scope. Verification needs a scope justification, a demo video and a privacy policy.", output: { verdict: "hard", scopes: ["gmail.send"], tier: "sensitive", steps: 9 } },
      { type: "budget", used: used(2, 1, 1) },
    ],
    [
      { type: "tool_call", tool: "read_provider_page", risk: "read", input: { url: "https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification" }, reason: "To quote what Google's reviewers check, from Google." },
      { type: "tool_result", tool: "read_provider_page", ok: true, summary: "Read 2,140 words. Reviewers check that the justification names the feature, explains why a narrower scope won't do, and matches the video.", output: { status: 200, words: 2140 } },
      { type: "budget", used: used(3, 2, 2) },
    ],
    [
      { type: "model", text: "Google wants the feature named plainly and a reason a narrower scope won't work. I'll write it around the Send button, since that is the only place the scope is used." },
      { type: "budget", used: used(4, 2, 2) },
    ],
    [
      { type: "tool_call", tool: "draft_document", risk: "draft", input: { kind: "scope_justification", slug: "google", scopes: ["gmail.send"] }, reason: "The justification is the document Google asks for first." },
      { type: "tool_result", tool: "draft_document", ok: true, summary: "Drafted a 180 word scope justification.", output: { artifactId, words: 180 } },
      artifact(artifactId, "scope_justification", "Scope justification for gmail.send", SCOPE_DOC),
      { type: "budget", used: used(5, 3, 4) },
    ],
    [
      { type: "model", text: "The draft is ready. Read it against your app: if anything it says about Send isn't true, change it before you paste it into the verification form." },
      status("done", "Drafted the scope justification for gmail.send. Review it, then paste it into Google's verification form."),
    ],
  ];
}

function seed() {
  if (seeded) return;
  seeded = true;

  // Running: two steps in, the rest arrive one per advance.
  {
    const m: Mock = { view: blank("demo-running", "Draft the scope justification for gmail.send", "google", "credits", 1), steps: goldenSteps("art-running"), delay: 2400, failOn: 3, advances: 0 };
    const all = m.steps;
    apply(m, all[0]);
    apply(m, all[1]);
    m.steps = all.slice(2);
    runs.set(m.view.run.id, m);
  }

  // Done.
  {
    const m: Mock = { view: blank("demo-done", "Draft the scope justification for gmail.send", "google", "credits", 180), steps: [], delay: 400 };
    const steps = goldenSteps("art-done");
    steps[2] = [
      { type: "tool_call", tool: "read_provider_page", risk: "read", input: { url: "https://developers.google.com/terms/api-services-user-data-policy-old" }, reason: "To quote what Google's reviewers check, from Google." },
      { type: "tool_result", tool: "read_provider_page", ok: false, summary: "The page answered 404. Carried on with the guide's sources instead." },
      { type: "budget", used: used(3, 2, 2) },
    ];
    for (const s of steps) apply(m, s);
    runs.set(m.view.run.id, m);
  }

  // Waiting for approval of an irreversible send.
  {
    const m: Mock = { view: blank("demo-approval", "Reply to Google's reviewer with the updated demo video link", "google", "credits", 12), steps: [], delay: 900 };
    const input = {
      to: "reviewer@example.com",
      subject: "Re: OAuth verification for Relay (project relay-prod)",
      body: "Hello,\n\nThe updated demo video now shows the consent screen and the Send button. Link: https://example.com/relay-demo\n\nThanks,\nThe Relay team",
      attachVideoLink: true,
      cc: ["founders@example.com"],
    };
    apply(m, [
      status("running"),
      { type: "plan", text: "1. Read the reviewer's last message from what you pasted.\n2. Write a short reply with the new video link.\n3. Ask you before sending anything." },
      { type: "budget", used: used(1, 0, 1) },
      { type: "tool_call", tool: "draft_document", risk: "draft", input: { kind: "support_email" }, reason: "A reply needs to answer exactly what the reviewer asked." },
      { type: "tool_result", tool: "draft_document", ok: true, summary: "Drafted a 46 word reply." },
      { type: "budget", used: used(2, 1, 2) },
      { type: "tool_call", tool: "demo_irreversible", risk: "irreversible", input, reason: "Sending is the step you asked for. It can't be taken back, so it waits for you." },
      approval(m, "ap-send", "demo_irreversible", {
        kind: "action",
        title: "Send this reply to the reviewer",
        summary: "Sends one email from the address on your account. It can't be unsent.",
        fields: [
          { label: "To", value: input.to },
          { label: "Cc", value: input.cc.join(", ") },
          { label: "Subject", value: input.subject },
          { label: "Message", value: input.body },
        ],
        destination: "Google's OAuth verification thread",
      }, input),
      status("waiting_approval"),
    ]);
    m.onApprove = (edited, wasEdited) => [
      [
        { type: "approval_decided", approvalId: "ap-send", decision: wasEdited ? "edited" : "approved" },
        status("running"),
      ],
      [
        { type: "tool_result", tool: "demo_irreversible", ok: true, summary: `Sent to ${String(edited?.to ?? input.to)}. Nothing else was sent.` },
        { type: "budget", used: used(3, 2, 2) },
      ],
      [{ type: "model", text: "Sent. Google usually answers a verification thread within a few working days." }, status("done", "Sent the reply to the reviewer.")],
    ];
    m.onReject = () => [
      [{ type: "approval_decided", approvalId: "ap-send", decision: "rejected" }, status("running")],
      [{ type: "tool_result", tool: "demo_irreversible", ok: false, summary: "Not sent. You said no." }],
      [{ type: "model", text: "Understood. Nothing was sent. The draft is still on this run if you want it." }, status("done", "You chose not to send the reply. Nothing was sent.")],
    ];
    runs.set(m.view.run.id, m);
  }

  // Waiting for an answer, on the user's own key.
  {
    const m: Mock = { view: blank("demo-question", "Check my Slack redirect URI", "slack", "byok", 4), steps: [], delay: 900 };
    apply(m, [
      status("running"),
      { type: "plan", text: "1. Get your Slack client ID and redirect URI.\n2. Probe Slack's authorize URL with them, logged out.\n3. Tell you what Slack answered and what to change." },
      { type: "budget", used: used(1, 0, 0) },
      { type: "tool_call", tool: "request_user_input", risk: "read", input: { question: "client_id and redirect_uri" }, reason: "The check needs your client ID and the exact redirect URI your app sends." },
      approval(m, "ap-question", "request_user_input", {
        kind: "question",
        title: "What are your Slack client ID and redirect URI?",
        summary: "Paste them as your app sends them, for example 1234.5678 and https://app.example.com/auth/slack/callback. The client secret is not needed.",
        fields: [],
      }, { question: "client_id and redirect_uri" }),
      status("waiting_approval"),
    ]);
    m.onApprove = (answer) => [
      [{ type: "approval_decided", approvalId: "ap-question", decision: "approved" }, { type: "tool_result", tool: "request_user_input", ok: true, summary: "You answered." }, status("running")],
      [
        { type: "tool_call", tool: "check_redirect_uri", risk: "verify", input: { slug: "slack", answer: answer?.answer ?? "" }, reason: "Slack says whether the redirect URI matches before anyone signs in." },
        { type: "tool_result", tool: "check_redirect_uri", ok: true, summary: "Slack answered redirect_uri_mismatch. The URI you sent is not in your app's Redirect URLs list.", output: { result: "redirect_uri_mismatch", status: 400 } },
        { type: "budget", used: used(2, 2, 0) },
      ],
      [{ type: "model", text: "Add the exact URI under OAuth and Permissions, Redirect URLs, then save. Slack matches the scheme, host and path." }, status("done", "Slack doesn't recognise that redirect URI yet. Add it to your app's Redirect URLs.")],
    ];
    m.onReject = () => [[{ type: "approval_decided", approvalId: "ap-question", decision: "rejected" }, status("done", "You skipped the question, so the check didn't run.")]];
    runs.set(m.view.run.id, m);
  }

  // Out of budget, with a partial review pack kept.
  {
    const m: Mock = { view: blank("demo-budget", "Plan my Google verification for gmail.readonly", "google", "credits", 60 * 26), steps: [], delay: 400 };
    apply(m, [
      status("running"),
      { type: "plan", text: "1. Read the guide for the restricted scope path.\n2. Estimate the wait.\n3. Draft the review pack, one document at a time." },
      { type: "budget", used: used(1, 0, 1) },
      { type: "tool_call", tool: "lookup_guide", risk: "read", input: { slug: "google" }, reason: "gmail.readonly is restricted, which means a security assessment." },
      { type: "tool_result", tool: "lookup_guide", ok: true, summary: "Restricted scope. Needs verification plus a yearly CASA security assessment." },
      { type: "tool_call", tool: "estimate_wait", risk: "read", input: { slug: "google", tier: "restricted" }, reason: "You'll want to know how long before any user can connect." },
      { type: "tool_result", tool: "estimate_wait", ok: true, summary: "Typically 6 to 12 weeks, mostly the security assessment.", output: { low: 6, high: 12, unit: "weeks" } },
      { type: "budget", used: used(4, 2, 5) },
      { type: "tool_call", tool: "draft_document", risk: "draft", input: { kind: "review_pack", slug: "google" }, reason: "The pack is everything the reviewer will ask for." },
      { type: "tool_result", tool: "draft_document", ok: true, summary: "Drafted the privacy policy section and the scope justification. The demo script was not started." },
      artifact("art-pack", "review_pack", "Review pack for gmail.readonly (partial)", "# Review pack for gmail.readonly\n\n## Privacy policy section\nRelay reads message metadata to sort the inbox. It does not sell or share Gmail data.\n\n## Scope justification\ngmail.readonly is needed to show the user's own threads inside Relay.\n\n## Demo video script\nNot drafted. The run stopped at its credit budget."),
      { type: "budget", used: used(7, 3, 12) },
      status("out_of_budget", "Reached the 12 credit budget before the demo video script."),
    ]);
    runs.set(m.view.run.id, m);
  }

  // Failed.
  {
    const m: Mock = { view: blank("demo-failed", "Check my Notion redirect URI", "notion", "credits", 60 * 50), steps: [], delay: 400 };
    apply(m, [
      status("running"),
      { type: "plan", text: "1. Probe Notion's authorize URL.\n2. Report what it answered." },
      { type: "budget", used: used(1, 0, 1) },
      status("failed", "The AI provider didn't answer twice in a row. You paid for 1 credit; the rest came back."),
    ]);
    runs.set(m.view.run.id, m);
  }

  // Cancelled.
  {
    const m: Mock = { view: blank("demo-cancelled", "Draft a privacy policy for my HubSpot integration", "hubspot", "credits", 60 * 72), steps: [], delay: 400 };
    apply(m, [
      status("running"),
      { type: "plan", text: "1. Read the HubSpot guide.\n2. Draft the policy sections HubSpot's marketplace asks for." },
      { type: "budget", used: used(1, 0, 1) },
      status("cancelled", "You cancelled the run."),
    ]);
    runs.set(m.view.run.id, m);
  }

  // Waiting on the provider.
  {
    const m: Mock = { view: blank("demo-external", "Tell me when Google answers my verification", "google", "credits", 60 * 30), steps: [], delay: 400 };
    apply(m, [
      status("running"),
      { type: "model", text: "Google hasn't answered yet. I'll check once a day and pick up when they do." },
      { type: "budget", used: used(1, 0, 1) },
      status("waiting_external", "Waiting for Google's reviewer. Checked once a day."),
    ]);
    runs.set(m.view.run.id, m);
  }
}

function view(m: Mock, events = m.view.events): RunView {
  const v = structuredClone(m.view);
  return { ...v, events: structuredClone(events) };
}

const ok = <T,>(data: T, status = 200): ApiResult<T> => ({ ok: true, status, data });
const fail = <T,>(status: number, error: string): ApiResult<T> => ({ ok: false, status, error });

export async function mockFetch<T>(path: string, init?: { method?: "GET" | "POST"; body?: unknown }): Promise<ApiResult<T>> {
  seed();
  const method = init?.method ?? "GET";
  const url = new URL(path, "http://mock.invalid");
  const parts = url.pathname.split("/").filter(Boolean); // api agent runs :id ...
  await sleep(180);

  if (url.pathname === "/api/credits") return ok<CreditsInfo>({ balance: 14, byok: { active: false, provider: null } }) as ApiResult<T>;

  if (url.pathname === "/api/agent/runs" && method === "GET") {
    const list = [...runs.values()].map((m) => {
      const { budget: _b, ...run } = m.view.run;
      void _b;
      return run;
    });
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return ok<RunList>({ runs: list, quoteCredits: QUOTE }) as ApiResult<T>;
  }

  if (url.pathname === "/api/agent/runs" && method === "POST") {
    const body = (init?.body ?? {}) as { task?: string; slug?: string };
    const task = String(body.task ?? "").trim();
    if (!task) return fail(400, "Tell the agent what to do.");
    if (/out of credits/i.test(task)) return fail(402, "You're out of credits.");
    const id = `run-${++counter}`;
    const m: Mock = { view: blank(id, task.slice(0, 2000), body.slug || null, "credits", 0), steps: goldenSteps(`art-${id}`), delay: 1600 };
    runs.set(id, m);
    return ok({ id, quoteCredits: QUOTE }) as ApiResult<T>;
  }

  const m = parts[0] === "api" && parts[1] === "agent" && parts[2] === "runs" ? runs.get(parts[3] ?? "") : undefined;
  if (!m) return fail(404, "That run doesn't exist.");
  const action = parts[4];

  if (!action && method === "GET") {
    const after = Number(url.searchParams.get("after") ?? -1);
    return ok(view(m, m.view.events.filter((e) => e.seq > after))) as ApiResult<T>;
  }

  if (action === "advance" && method === "POST") {
    await sleep(m.delay);
    m.advances = (m.advances ?? 0) + 1;
    if (m.failOn === m.advances) {
      return fail(503, "The agent is busy. Try again.");
    }
    if (m.view.run.status !== "running" && m.view.run.status !== "queued") return ok(view(m, [])) as ApiResult<T>;
    const next = m.steps.shift();
    if (!next) return ok(view(m, apply(m, [status("done")]))) as ApiResult<T>;
    return ok(view(m, apply(m, next))) as ApiResult<T>;
  }

  if (action === "approvals" && method === "POST") {
    const approvalId = parts[5];
    const pending = m.view.approvals.find((a) => a.id === approvalId);
    if (!pending) return fail(404, "That approval was already decided.");
    const body = (init?.body ?? {}) as { decision?: string; input?: Record<string, unknown> };
    m.view.approvals = m.view.approvals.filter((a) => a.id !== approvalId);
    const edited = body.input !== undefined && pending.tool !== "request_user_input" && JSON.stringify(body.input) !== JSON.stringify(pending.input);
    const steps = body.decision === "approve" ? (m.onApprove?.(body.input, edited) ?? []) : (m.onReject?.() ?? []);
    const [first, ...rest] = steps;
    if (first) apply(m, first);
    m.steps = rest;
    return ok({ ok: true }) as ApiResult<T>;
  }

  if (action === "cancel" && method === "POST") {
    if (["done", "failed", "cancelled", "out_of_budget"].includes(m.view.run.status)) return fail(409, "This run has already finished.");
    m.steps = [];
    m.view.approvals = [];
    apply(m, [status("cancelled", "You cancelled the run.")]);
    return ok({ ok: true }) as ApiResult<T>;
  }

  if (action === "artifacts" && method === "GET") {
    const a = bodies.get(parts[5] ?? "");
    if (!a || !m.view.artifacts.some((x) => x.id === a.id)) return fail(404, "That document doesn't exist.");
    return ok({ artifact: a }) as ApiResult<T>;
  }

  return fail(404, "Not found.");
}
