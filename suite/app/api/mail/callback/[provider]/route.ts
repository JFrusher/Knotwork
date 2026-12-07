import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { exchangeCode, isProvider, seal } from "@/lib/mail/mail";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Back from the provider: keep the account, encrypted, and return to the account page. */
export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const url = new URL(request.url);
  const back = (outcome: string) => NextResponse.redirect(`${url.origin}/settings?tab=account&mail=${outcome}`);
  try {
    const { provider } = await context.params;
    const jar = await cookies();
    const expected = jar.get("mail_state")?.value;
    jar.delete({ name: "mail_state", path: "/api/mail" });
    const code = url.searchParams.get("code");
    if (!isProvider(provider) || !code || !expected || url.searchParams.get("state") !== expected) return back("failed");

    const user = await currentUser();
    const admin = adminDocumentsClient();
    if (!user || !admin) return back("failed");

    const { email, refreshToken } = await exchangeCode(provider, code, `${url.origin}/api/mail/callback/${provider}`);
    const { error } = await admin.from("mail_accounts").upsert({ user_id: user.id, provider, email, token: seal(refreshToken) });
    if (error) throw new Error(error.message);
    return back("connected");
  } catch (error) {
    requestLog(request).error({ err: error }, "[mail] GET /api/mail/callback");
    return back("failed");
  }
}
