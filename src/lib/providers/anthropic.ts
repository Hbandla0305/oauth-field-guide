import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";

/*
  Claude, for people who bring their own Anthropic key. Server only.

  Models: Claude Opus 5.5 for guide writing, drafts, review packs and answers; Claude Haiku 5.5 for
  the cheap structured checks (screening, gap check, audit). Thinking is adaptive (always on for
  Opus 5.5); depth is set with effort. Requests always stream, because the SDK refuses large
  non-streaming requests and guide writing allows a long output.

  Opus 5.5 requests opt into Anthropic's server-side refusal fallback ("default" routing), so a
  request declined by a safety classifier is retried on a fallback model inside the same call.
*/
export const CLAUDE_MODELS = { quality: "claude-opus-5-5", cheap: "claude-haiku-5-5" } as const;

type Effort = "low" | "medium" | "high";
export type ClaudeUsage = { input_tokens: number; output_tokens: number };

export class ClaudeRefusal extends Error {
  constructor(readonly category: string | null) {
    super("Claude declined this request.");
    this.name = "ClaudeRefusal";
  }
}

// A fresh client per request on the user's key; never cached.
function clientFor(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, maxRetries: 1 });
}

function fallbackFields(model: string) {
  // Server-side fallback is available for Opus 5.5; Haiku 5.5 has none.
  return model === CLAUDE_MODELS.quality ? { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const } : {};
}

type Message = { role: "user" | "assistant"; content: string };

async function run(apiKey: string, params: {
  model: string;
  system: string;
  messages: Message[];
  maxTokens: number;
  effort: Effort;
  format?: ReturnType<typeof jsonSchemaOutputFormat>;
  signal?: AbortSignal;
  onText?: (delta: string) => void;
}): Promise<{ text: string; usage: ClaudeUsage; model: string }> {
  const stream = clientFor(apiKey).beta.messages.stream(
    {
      model: params.model,
      max_tokens: params.maxTokens,
      system: params.system,
      messages: params.messages,
      output_config: { effort: params.effort, ...(params.format ? { format: params.format } : {}) },
      ...fallbackFields(params.model),
    },
    { signal: params.signal },
  );
  if (params.onText) {
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") params.onText(event.delta.text);
    }
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new ClaudeRefusal(final.stop_details?.category ?? null);
  const text = final.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return { text, usage: { input_tokens: final.usage.input_tokens, output_tokens: final.usage.output_tokens }, model: final.model };
}

// Structured output: the JSON schema comes from the same zod schema the OpenAI path uses, and the
// result is validated with that schema, so every provider is held to one definition.
export async function claudeStructured<S extends z.ZodTypeAny>(
  apiKey: string,
  args: { model: string; system: string; input: string; schema: S; name: string; maxTokens: number; effort: Effort; signal?: AbortSignal },
): Promise<{ parsed: z.infer<S> | null; usage: ClaudeUsage }> {
  const jsonSchema = zodTextFormat(args.schema, args.name).schema as { type: "object" } & Record<string, unknown>;
  const { text, usage } = await run(apiKey, {
    model: args.model,
    system: args.system,
    messages: [{ role: "user", content: args.input }],
    maxTokens: args.maxTokens,
    effort: args.effort,
    format: jsonSchemaOutputFormat(jsonSchema as never),
    signal: args.signal,
  });
  let parsed: z.infer<S> | null = null;
  try {
    const result = args.schema.safeParse(JSON.parse(text));
    parsed = result.success ? result.data : null;
  } catch {
    parsed = null;
  }
  return { parsed, usage };
}

// Plain text (chat, Slack and MCP answers). `onText` streams deltas as they arrive.
export async function claudeText(
  apiKey: string,
  args: { model: string; system: string; messages: Message[]; maxTokens: number; effort: Effort; signal?: AbortSignal; onText?: (delta: string) => void },
): Promise<{ text: string; usage: ClaudeUsage }> {
  const { text, usage } = await run(apiKey, args);
  return { text, usage };
}

// HTTP status of an Anthropic API error, for the bring-your-own-key error message.
export function claudeStatus(err: unknown): number | null {
  return err instanceof Anthropic.APIError ? (err.status ?? null) : null;
}

// One tool-calling turn for the agent harness (src/lib/harness/model.ts). `messages` is the whole
// conversation in Anthropic's own shape, including earlier assistant turns exactly as returned
// (thinking blocks and all, which tool use with thinking requires). Returns the assistant content
// unchanged so the caller can append it as is. Thinking stays adaptive; depth is set with effort.
export async function claudeTools(
  apiKey: string,
  args: {
    model: string;
    system: string;
    messages: Anthropic.Beta.BetaMessageParam[];
    tools: Anthropic.Beta.BetaTool[];
    maxTokens: number;
    effort: Effort;
    signal?: AbortSignal;
  },
): Promise<{ content: Anthropic.Beta.BetaContentBlock[]; stopReason: string | null; usage: ClaudeUsage & { cache_read_input_tokens: number }; model: string }> {
  const stream = clientFor(apiKey).beta.messages.stream(
    {
      model: args.model,
      max_tokens: args.maxTokens,
      system: args.system,
      messages: args.messages,
      tools: args.tools,
      tool_choice: { type: "auto" },
      output_config: { effort: args.effort },
      ...fallbackFields(args.model),
    },
    { signal: args.signal },
  );
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new ClaudeRefusal(final.stop_details?.category ?? null);
  return {
    content: final.content,
    stopReason: final.stop_reason,
    usage: { input_tokens: final.usage.input_tokens, output_tokens: final.usage.output_tokens, cache_read_input_tokens: final.usage.cache_read_input_tokens ?? 0 },
    model: final.model,
  };
}
