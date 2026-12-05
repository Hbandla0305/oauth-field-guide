import type { z } from "zod";
import { GATED, type ToolDef } from "./types";

// Tools are declared with defineTool and collected in ./tools/index.ts. The registry checks the
// rules a tool must meet to exist at all; the runner enforces the rest at call time.
export function defineTool<I extends z.ZodTypeAny, O extends z.ZodTypeAny>(def: ToolDef<I, O>): ToolDef<I, O> {
  if (!/^[a-z][a-z0-9_]{1,47}$/.test(def.name)) throw new Error(`Tool name "${def.name}" must be snake_case`);
  if (GATED.has(def.risk) && !def.preview) throw new Error(`Tool "${def.name}" is ${def.risk} and needs a preview for the approval card`);
  if (def.costCredits !== undefined && (!Number.isInteger(def.costCredits) || def.costCredits < 0)) throw new Error(`Tool "${def.name}" costCredits must be a whole number >= 0`);
  return def;
}

export function buildRegistry(tools: ToolDef[]): Map<string, ToolDef> {
  const map = new Map<string, ToolDef>();
  for (const t of tools) {
    if (map.has(t.name)) throw new Error(`Duplicate tool "${t.name}"`);
    map.set(t.name, t);
  }
  return map;
}
