import { NextResponse } from "next/server";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { mailProviders } from "@/lib/mail/mail";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Which address this person sends from, if any, and which providers they could connect. */
export async function GET(request: Request) {
  try {
    const user = await currentUser();
    const admin = adminDocumentsClient();
    if (!user || !admin) return NextResponse.json({ email: null, provider: null, providers: [] });
    const { data, error } = await admin.from("mail_accounts").select("email, provider").eq("user_id", user.id).maybeSingle();
    if (error) throw new Error(error.message);
    return NextResponse.json({ email: data?.email ?? null, provider: data?.provider ?? null, providers: mailProviders() });
  } catch (error) {
    requestLog(request).error({ err: error }, "[mail] GET /api/mail/account");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Forget the account. To take Knotwork's permission away too, remove it in Google or Microsoft. */
export async function DELETE(request: Request) {
  try {
    const user = await currentUser();
    const admin = adminDocumentsClient();
    if (!user || !admin) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { error } = await admin.from("mail_accounts").delete().eq("user_id", user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  } catch (error) {
    requestLog(request).error({ err: error }, "[mail] DELETE /api/mail/account");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
