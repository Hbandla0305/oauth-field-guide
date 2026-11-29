// Product email through Resend's REST API (no SDK). Server only.
// Env: RESEND_API_KEY; EMAIL_FROM (a verified sender, e.g. "OAuth Pilot <hello@oauthpilot.hrudvibandla.com>");
// EMAIL_REPLY_TO (optional, the inbox replies should reach).
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(msg: { to: string; subject: string; text: string; html: string }): Promise<void> {
  if (!emailConfigured()) throw new Error("Email is not set up");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [msg.to],
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  // Never log the recipient or the message: they can hold a sign-in code.
  if (!res.ok) throw new Error(`Resend returned ${res.status}`);
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// The sign-in code email. Plain, readable in any client, the code set large and copyable.
export function signInCodeEmail(code: string, minutes: number) {
  const subject = `${code} is your OAuth Pilot sign-in code`;
  const text = `Your OAuth Pilot sign-in code is ${code}.\n\nIt works once and expires in ${minutes} minutes. If you didn't ask for it, ignore this email; nobody can sign in without the code.`;
  const html = `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#f8f6f1;color:#1f1a17;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
<div style="max-width:440px;margin:0 auto">
<p style="font-size:16px;margin:0 0 16px">Your OAuth Pilot sign-in code:</p>
<p style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:36px;letter-spacing:6px;margin:0 0 16px">${escape(code)}</p>
<p style="font-size:14px;color:#5c5650;margin:0">It works once and expires in ${minutes} minutes. If you didn't ask for it, ignore this email; nobody can sign in without the code.</p>
</div></body></html>`;
  return { subject, text, html };
}
