import { accountsLive, getSession } from "@/lib/auth";
import { balance, signInPath, signupSkipped } from "@/lib/credits";
import { runnableProviders, type KeyProvider } from "@/lib/key-vault";
import { TOO_MANY_MESSAGE, takeUserRequest } from "@/lib/user-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "cache-control": "no-store" };

// The signed-in user's credit balance, whether their sign-up credits were skipped (the network had
// already claimed them today), and whether AI actions run on their own key (then they cost 0).
// `byok.provider` is the key used for drafts and review packs (OpenAI when they have one);
// `byok.providers` lists every usable key (questions prefer Groq).
export async function GET() {
  if (!accountsLive()) return Response.json({ error: "Accounts aren't switched on yet." }, { status: 404, headers: noStore });
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in to see your credits.", signIn: signInPath("/") }, { status: 401, headers: noStore });
  if (!(await takeUserRequest(session.user.id, "credits-read"))) return Response.json({ error: TOO_MANY_MESSAGE }, { status: 429, headers: noStore });
  try {
    const [credits, skipped, providers] = await Promise.all([
      balance(session.user.id),
      signupSkipped(session.user.id),
      runnableProviders(session.user.id).catch((): KeyProvider[] => []),
    ]);
    const provider = providers.includes("openai") ? "openai" : providers.includes("groq") ? "groq" : null;
    return Response.json({ balance: credits, signupSkipped: skipped, byok: { active: provider !== null, provider, providers } }, { headers: noStore });
  } catch (e) {
    console.error("credits lookup failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "Credits are unavailable right now." }, { status: 503, headers: noStore });
  }
}
