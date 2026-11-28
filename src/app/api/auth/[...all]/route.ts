import { authConfigured, getAuth } from "@/lib/auth";

// Better Auth handles every /api/auth/* request: sign-in, OAuth callbacks, session, sign-out.
function handle(req: Request): Promise<Response> | Response {
  if (!authConfigured()) return Response.json({ error: "Sign-in is not set up" }, { status: 503 });
  return getAuth().handler(req);
}

export const GET = handle;
export const POST = handle;
