import type Anthropic from "@anthropic-ai/sdk";
import type { ResponseInputItem, FunctionTool } from "openai/resources/responses/responses";
import { z } from "zod";
import { byokError, clientFor, groqSafe, ourCost, type Route } from "../ai";
import { costOf } from "../agent/config";
import { claudeText, claudeTools } from "../providers/anthropic";
import { CLAUDE_PRICES, HARNESS } from "./config";
import type { ToolDef } from "./types";

/*
  Provider-neutral tool calling for the harness (docs/AGENT_HARNESS.md). The conversation is
  stored in agent_run.model_state in a neutral shape (no keys, no provider objects except Claude's
  own assistant content, which tool use with thinking requires us to send back unchanged) and is
  converted to the provider's format on every step:

    OpenAI and Groq   Responses API, function tools; tool results as function_call_output items.
                      Groq goes through groqSafe (no `store`, no "minimal" effort).
    Claude            Messages API (beta, streamed, finalMessage) via providers/anthropic
                      claudeTools; tool results as tool_result blocks in one user message.

  House runs try our routes in order (a failed step moves to the next provider; the neutral state
  makes that safe). Bring-your-own-key runs have exactly one route and never fall back: a failure
  is a ByokError with our own message.
*/

export type ToolCall = { id: string; name: string; args: unknown; argsError?: string };

export type ToolResultMessage = { callId: string; name: string; content: string; isError: boolean };

export type NeutralMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; toolCalls: ToolCall[]; anthropic?: unknown[] }
  | { role: "tool"; results: ToolResultMessage[] };

export type ToolSchema = { name: string; description: string; parameters: Record<string, unknown> };

export type StepResult = {
  text: string;
  toolCalls: ToolCall[];
  // What the step cost us (0 on the user's key) and its list price (for the user's safety cap).
  usd: number;
  listUsd: number;
  model: string;
  // Claude only: the assistant content exactly as returned, to append to the conversation.
  anthropic?: unknown[];
};

export interface ModelAdapter {
  readonly byok: boolean;
  step(args: { system: string; messages: NeutralMessage[]; tools: ToolSchema[]; signal: AbortSignal }): Promise<StepResult>;
  generate(args: { system: string; input: string; maxTokens: number; signal: AbortSignal }): Promise<{ text: string; usd: number; listUsd: number }>;
}

// ---- Tool schemas ----

// JSON Schema for a tool's input from its zod schema (zod v4). The `$schema` key is dropped; both
// APIs want a plain object schema.
export function toolSchema(tool: ToolDef): ToolSchema {
  const schema = z.toJSONSchema(tool.input, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
  delete schema.$schema;
  if (schema.type !== "object") throw new Error(`Tool "${tool.name}" input must be a zod object`);
  return { name: tool.name, description: tool.description, parameters: schema };
}

export function toolSchemas(tools: Iterable<ToolDef>): ToolSchema[] {
  return [...tools].map(toolSchema);
}

// ---- Cost ----

type OpenAIUsage = Parameters<typeof costOf>[1];

function listPriceOpenAI(model: string, usage: OpenAIUsage): number {
  try {
    return costOf(model, usage);
  } catch {
    return 0;
  }
}

export function claudeListUsd(model: string, usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number }): number {
  // Unknown model: price it as Opus so the safety cap errs on the side of stopping.
  const p = CLAUDE_PRICES[model] ?? CLAUDE_PRICES["claude-opus-5-5"];
  return (usage.input_tokens * p.input + (usage.cache_read_input_tokens ?? 0) * p.cacheRead + usage.output_tokens * p.output) / 1_000_000;
}

// ---- Conversions ----

function parseArgs(raw: string): { args: unknown; argsError?: string } {
  try {
    return { args: raw.trim() ? JSON.parse(raw) : {} };
  } catch {
    return { args: null, argsError: "The arguments were not valid JSON." };
  }
}

export function toOpenAIInput(messages: NeutralMessage[]): ResponseInputItem[] {
  const items: ResponseInputItem[] = [];
  for (const m of messages) {
    if (m.role === "user") items.push({ role: "user", content: m.text });
    else if (m.role === "assistant") {
      if (m.text) items.push({ role: "assistant", content: m.text });
      for (const c of m.toolCalls) items.push({ type: "function_call", call_id: c.id, name: c.name, arguments: JSON.stringify(c.args ?? {}) });
    } else {
      for (const r of m.results) items.push({ type: "function_call_output", call_id: r.callId, output: r.isError ? `ERROR: ${r.content}` : r.content });
    }
  }
  return items;
}

export function toAnthropicMessages(messages: NeutralMessage[]): Anthropic.Beta.BetaMessageParam[] {
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: m.text });
    else if (m.role === "assistant") {
      if (m.anthropic?.length) out.push({ role: "assistant", content: m.anthropic as Anthropic.Beta.BetaContentBlockParam[] });
      else {
        // Written by another provider (house fallback can't reach Claude today, but keep it valid).
        const content: Anthropic.Beta.BetaContentBlockParam[] = [];
        if (m.text) content.push({ type: "text", text: m.text });
        for (const c of m.toolCalls) content.push({ type: "tool_use", id: c.id.replace(/[^A-Za-z0-9_-]/g, "_"), name: c.name, input: c.args ?? {} });
        if (content.length) out.push({ role: "assistant", content });
      }
    } else {
      out.push({
        role: "user",
        content: m.results.map((r) => ({ type: "tool_result" as const, tool_use_id: r.callId.replace(/[^A-Za-z0-9_-]/g, "_"), content: r.content, is_error: r.isError || undefined })),
      });
    }
  }
  return out;
}

// ---- Live adapter ----

function openAITools(tools: ToolSchema[]): FunctionTool[] {
  // Not strict: strict mode needs every property required, and tools have optional fields. The
  // harness validates every input with the tool's zod schema anyway.
  return tools.map((t) => ({ type: "function", name: t.name, description: t.description, parameters: t.parameters, strict: false }));
}

function aborted(err: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (err instanceof Error && err.name === "AbortError");
}

async function stepOn(route: Route, args: { system: string; messages: NeutralMessage[]; tools: ToolSchema[]; signal: AbortSignal }): Promise<StepResult> {
  if (route.provider === "anthropic") {
    const res = await claudeTools(route.apiKey!, {
      model: route.model,
      system: args.system,
      messages: toAnthropicMessages(args.messages),
      tools: args.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters as Anthropic.Beta.BetaTool.InputSchema })),
      maxTokens: HARNESS.maxModelOutputTokens + 8_000, // thinking counts against max_tokens
      effort: "medium",
      signal: args.signal,
    });
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const toolCalls: ToolCall[] = res.content.flatMap((b) => (b.type === "tool_use" ? [{ id: b.id, name: b.name, args: b.input }] : []));
    return { text, toolCalls, usd: 0, listUsd: claudeListUsd(res.model, res.usage), model: res.model, anthropic: res.content as unknown[] };
  }
  const res = await clientFor(route).responses.create(
    {
      model: route.model,
      instructions: args.system,
      input: toOpenAIInput(args.messages),
      tools: openAITools(args.tools),
      tool_choice: "auto",
      reasoning: { effort: "low" },
      max_output_tokens: HARNESS.maxModelOutputTokens,
      store: false,
      ...groqSafe(route, "low"),
    },
    { signal: args.signal },
  );
  const toolCalls: ToolCall[] = [];
  for (const item of res.output) {
    if (item.type === "function_call") toolCalls.push({ id: item.call_id, name: item.name, ...parseArgs(item.arguments) });
  }
  const text = res.output_text ?? "";
  if (!text.trim() && !toolCalls.length) throw new Error(`${route.model} returned nothing`);
  return { text, toolCalls, usd: ourCost(route, res.usage), listUsd: listPriceOpenAI(route.model, res.usage), model: route.model };
}

async function generateOn(route: Route, args: { system: string; input: string; maxTokens: number; signal: AbortSignal }): Promise<{ text: string; usd: number; listUsd: number }> {
  if (route.provider === "anthropic") {
    const { text, usage } = await claudeText(route.apiKey!, {
      model: route.model,
      system: args.system,
      messages: [{ role: "user", content: args.input }],
      maxTokens: args.maxTokens + 8_000,
      effort: "medium",
      signal: args.signal,
    });
    return { text, usd: 0, listUsd: claudeListUsd(route.model, usage) };
  }
  const res = await clientFor(route).responses.create(
    { model: route.model, instructions: args.system, input: args.input, reasoning: { effort: "low" }, max_output_tokens: args.maxTokens, store: false, ...groqSafe(route, "low") },
    { signal: args.signal },
  );
  if (!res.output_text?.trim()) throw new Error(`${route.model} returned an empty answer`);
  return { text: res.output_text, usd: ourCost(route, res.usage), listUsd: listPriceOpenAI(route.model, res.usage) };
}

// `routes` comes from routesFor(tier, byok): our routes in order, or the user's single route.
export function liveModel(routes: Route[], byok: boolean): ModelAdapter {
  if (!routes.length) throw new Error("No AI provider is configured.");
  if (byok && routes.length !== 1) throw new Error("A bring-your-own-key run has exactly one route");
  async function withRoutes<T>(label: string, signal: AbortSignal, call: (r: Route) => Promise<T>): Promise<T> {
    let last: unknown;
    for (const [i, r] of routes.entries()) {
      try {
        return await call(r);
      } catch (err) {
        if (aborted(err, signal)) throw err;
        // The user's key failed: our message, never the provider's (it can echo the key).
        if (byok) throw byokError(r, err);
        last = err;
        console.warn(`[harness] ${label}: ${r.provider}/${r.model} failed (${err instanceof Error ? err.message.slice(0, 200) : "error"})${i < routes.length - 1 ? ", trying the next provider" : ""}`);
      }
    }
    throw last instanceof Error ? last : new Error("The AI provider failed");
  }
  return {
    byok,
    step: (args) => withRoutes("step", args.signal, (r) => stepOn(r, args)),
    generate: (args) => withRoutes("generate", args.signal, (r) => generateOn(r, args)),
  };
}

// ---- Scripted adapter (offline checks and `--dry` evals) ----

// Each script entry answers one step: either a fixed result or a function of the conversation so far.
export type ScriptedStep = Partial<StepResult> | ((messages: NeutralMessage[]) => Partial<StepResult>);

export function scriptedModel(script: ScriptedStep[], opts: { usdPerStep?: number; byok?: boolean; generateText?: string } = {}): ModelAdapter & { calls: number } {
  const adapter = {
    byok: Boolean(opts.byok),
    calls: 0,
    async step(args: { messages: NeutralMessage[] }): Promise<StepResult> {
      const entry = script[Math.min(adapter.calls, script.length - 1)];
      adapter.calls++;
      const r = typeof entry === "function" ? entry(args.messages) : entry;
      const usd = opts.usdPerStep ?? 0.001;
      return { text: r?.text ?? "", toolCalls: r?.toolCalls ?? [], usd: opts.byok ? 0 : usd, listUsd: usd, model: "scripted" };
    },
    async generate(): Promise<{ text: string; usd: number; listUsd: number }> {
      const usd = opts.usdPerStep ?? 0.001;
      return { text: opts.generateText ?? "generated text", usd: opts.byok ? 0 : usd, listUsd: usd };
    },
  };
  return adapter;
}
