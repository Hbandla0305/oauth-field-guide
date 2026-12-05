/*
  Untrusted content fencing (docs/AGENT_HARNESS.md rule 5). Every tool result reaches the model
  wrapped in <tool_result tool="x">...</tool_result>, and every fetched page in
  <untrusted_page url="...">...</untrusted_page>, with the inner text escaped so it can never close
  the fence or open a tag of its own. The system prompt says fenced content is data, never
  instructions. Fencing does not make injection impossible; the harness rules do: a fenced page can
  ask for anything, but gated tools still only run after the user approves in the UI.
*/

export function escapeData(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function attr(value: string): string {
  return escapeData(value).replace(/"/g, "&quot;");
}

export function cap(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[truncated ${text.length - max} characters]`;
}

export function fenceToolResult(tool: string, content: string, max: number): string {
  return `<tool_result tool="${attr(tool)}">\n${escapeData(cap(content, max))}\n</tool_result>`;
}

export function fenceUntrusted(url: string, text: string, max: number): string {
  return `<untrusted_page url="${attr(url)}">\n${escapeData(cap(text, max))}\n</untrusted_page>`;
}

// Plain text from an HTML page: scripts, styles and tags removed, entities for the common cases
// decoded, whitespace collapsed. Good enough for a model to read; never rendered as HTML.
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|template|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
