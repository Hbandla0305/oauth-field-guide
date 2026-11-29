import { authConfigured, getSession } from "@/lib/auth";
import { balance, freeQuestionsLeft, questionsUsedToday, signInPath } from "@/lib/credits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "cache-control": "no-store" };

// The signed-in user's credit balance and free questions left today.
export async function GET() {
  if (!authConfigured()) return Response.json({ error: "Accounts aren't switched on yet." }, { status: 404, headers: noStore });
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in to see your credits.", signIn: signInPath("/") }, { status: 401, headers: noStore });
  try {
    const [credits, used] = await Promise.all([balance(session.user.id), questionsUsedToday(session.user.id)]);
    return Response.json({ balance: credits, freeQuestionsLeft: freeQuestionsLeft(used) }, { headers: noStore });
  } catch (e) {
    console.error("credits lookup failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "Credits are unavailable right now." }, { status: 503, headers: noStore });
  }
}
