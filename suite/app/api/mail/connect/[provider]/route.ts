import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/accounts/serverClient";
import { authorizeUrl, isProvider, mailProviders } from "@/lib/mail/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Off to Google or Microsoft to ask for permission to send, and nothing else. */
export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (!isProvider(provider) || !mailProviders().includes(provider)) {
    return NextResponse.json({ error: "That mail provider is not set up on this deployment." }, { status: 404 });
  }
  const origin = new URL(request.url).origin;
  if (!(await currentUser())) return NextResponse.redirect(`${origin}/login?next=%2Faccount`);

  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(authorizeUrl(provider, `${origin}/api/mail/callback/${provider}`, state));
  response.cookies.set("mail_state", state, { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/api/mail", maxAge: 600 });
  return response;
}
