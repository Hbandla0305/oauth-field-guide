import { z } from "zod";
import { defineTool } from "../registry";

// Asks the person a question. Its risk is "read" (no side effects), but its preview has
// kind "question": the runner must treat any tool whose preview kind is "question" as gated,
// pause the run in waiting_approval with a text field, and run the tool only after the person
// answers, with their answer merged into the stored input as `answer`. The model never supplies it.
export const requestUserInput = defineTool({
  name: "request_user_input",
  description:
    "Ask the person one short question when you need a fact only they know (client ID, app name, which scopes, a decision). The run pauses until they answer. Ask only what you cannot look up.",
  risk: "read",
  input: z
    .object({
      question: z.string().trim().min(3).max(500).describe("One clear question."),
      why: z.string().trim().min(3).max(300).describe("Why you need it, in one sentence."),
      answer: z.string().max(2_000).optional().describe("Leave empty. Filled in by the person, never by you."),
    })
    .strict(),
  output: z.object({ answer: z.string() }),
  preview: (input) => ({
    kind: "question",
    title: "The agent has a question",
    summary: input.question,
    fields: [
      { label: "Question", value: input.question },
      { label: "Why it asks", value: input.why },
    ],
  }),
  async run(input) {
    if (input.answer === undefined) throw new Error("No answer yet: this tool runs only after the person answers.");
    return { answer: input.answer.trim() };
  },
});
