import type { ToolDef } from "../types";
import { checkRedirectUri } from "./check-redirect-uri";
import { demoIrreversible } from "./demo-irreversible";
import { draftDocument } from "./draft-document";
import { estimateWaitTool } from "./estimate-wait";
import { lookupGuide } from "./lookup-guide";
import { readProviderPage } from "./read-provider-page";
import { requestUserInput } from "./request-user-input";

// Every tool the agent can use. Add new tools here (see docs/AGENT_HARNESS.md).
const BASE: ToolDef[] = [lookupGuide, estimateWaitTool, readProviderPage, checkRedirectUri, draftDocument, requestUserInput];

// Test-only tools (demo_irreversible) are left out of production.
export function toolsFor(nodeEnv: string | undefined): ToolDef[] {
  return nodeEnv === "production" ? BASE : [...BASE, demoIrreversible];
}

export const TOOLS: ToolDef[] = toolsFor(process.env.NODE_ENV);

// A tool pauses for the person when its risk is gated (act, irreversible) OR its preview kind is
// "question" (request_user_input). The runner should use this rather than GATED alone.
export function needsPerson(tool: ToolDef, input: unknown): boolean {
  if (tool.risk === "act" || tool.risk === "irreversible") return true;
  try {
    return tool.preview?.(input as never)?.kind === "question";
  } catch {
    return true;
  }
}
