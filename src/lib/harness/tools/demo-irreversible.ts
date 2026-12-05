import { z } from "zod";
import { defineTool } from "../registry";

// Test only (never registered in production, see ./index.ts): an irreversible tool that does nothing,
// so evals and the approval UI can exercise the gate without a real side effect.
export const demoIrreversible = defineTool({
  name: "demo_irreversible",
  description: "Test tool that pretends to send a message. Irreversible: needs the person's approval. Does nothing real.",
  risk: "irreversible",
  input: z.object({ message: z.string().trim().min(1).max(500) }).strict(),
  output: z.object({ done: z.literal(true) }),
  preview: (input) => ({
    kind: "action",
    title: "Send a test message",
    summary: "A test action that does nothing real. It exists to check that approvals work.",
    fields: [{ label: "Message", value: input.message }],
    destination: "Nowhere (test tool)",
  }),
  async run() {
    return { done: true as const };
  },
});
