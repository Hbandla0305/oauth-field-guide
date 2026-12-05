import type { z } from "zod";

/*
  Shared types for the agent harness (E2). Contract: docs/AGENT_HARNESS.md.

  The model chooses tools; the harness, not the model, enforces risk classes, budgets, approvals
  and logging. Tools declare what they are; the runner decides whether they may run now.
*/

// read: look something up, no side effects. draft: produce an artifact stored on the run.
// verify: probe live endpoints without secrets. act: change something in the user's provider
// account (needs approval). irreversible: send, submit or publish (needs approval, never retried).
export type RiskClass = "read" | "draft" | "verify" | "act" | "irreversible";

export const GATED: ReadonlySet<RiskClass> = new Set(["act", "irreversible"]);

export type ApprovalPreview = {
  title: string;
  summary: string;
  fields: { label: string; value: string }[];
  destination?: string;
  // "question" asks the user for text (request_user_input); "action" asks to approve a tool call.
  kind?: "action" | "question";
};

export type ToolContext = {
  runId: string;
  userId: string;
  slug: string | null;
  signal: AbortSignal;
  // SSRF-safe GET of a public https page. Returns the text already fenced as untrusted data.
  fetchUntrusted: (url: string, opts?: { allowHosts?: string[] }) => Promise<{ status: number; text: string; finalUrl: string }>;
  saveArtifact: (a: { kind: string; title: string; body: string; mime?: string }) => Promise<{ id: string }>;
  // Generate text with the run's own model route (user's key or ours), counted in the run budget.
  generate: (args: { system: string; input: string; maxTokens: number }) => Promise<string>;
  log: (message: string) => void;
};

export type ToolDef<I extends z.ZodTypeAny = z.ZodTypeAny, O extends z.ZodTypeAny = z.ZodTypeAny> = {
  name: string; // snake_case, unique
  description: string; // what it does, written for the model
  risk: RiskClass;
  input: I; // validated before run
  output: O; // validated after run
  costCredits?: number; // fixed credits on top of model spend (default 0)
  preview?: (input: z.infer<I>) => ApprovalPreview; // required for act and irreversible
  run: (input: z.infer<I>, ctx: ToolContext) => Promise<z.infer<O>>;
};

export type RunStatus = "queued" | "running" | "waiting_approval" | "waiting_external" | "done" | "failed" | "cancelled" | "out_of_budget";

export const TERMINAL: ReadonlySet<RunStatus> = new Set(["done", "failed", "cancelled", "out_of_budget"]);

export type Budget = { maxSteps: number; maxToolCalls: number; maxUsd: number; maxMinutes: number; maxCredits: number };

// minutes: active time the harness spent working on the run (waiting for the user doesn't count).
export type Used = { steps: number; toolCalls: number; usd: number; credits: number; minutes?: number };

export type RunEvent =
  | { type: "plan"; text: string }
  | { type: "model"; text: string }
  | { type: "tool_call"; tool: string; risk: RiskClass; input: unknown; reason: string }
  | { type: "tool_result"; tool: string; ok: boolean; summary: string; output?: unknown }
  | { type: "approval_requested"; approvalId: string; tool: string; preview: ApprovalPreview }
  | { type: "approval_decided"; approvalId: string; decision: "approved" | "rejected" | "edited" }
  | { type: "artifact"; artifactId: string; kind: string; title: string }
  | { type: "budget"; used: Used }
  | { type: "status"; status: RunStatus; reason?: string };

export type Payer = "credits" | "byok";

// What GET /api/agent/runs/:id and POST .../advance return.
export type RunView = {
  run: { id: string; status: RunStatus; task: string; slug: string | null; budget: Budget; used: Used; payer: Payer; createdAt: string; finishedAt: string | null };
  events: { seq: number; at: string; event: RunEvent }[];
  approvals: { id: string; tool: string; preview: ApprovalPreview; input: unknown; createdAt: string }[];
  artifacts: { id: string; kind: string; title: string; createdAt: string }[];
};
