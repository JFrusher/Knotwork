import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/accounts/serverClient";
import { isOnWedding } from "@/lib/accounts/requestedWedding";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { isProvider, MailUnclear, open, seal, send } from "@/lib/mail/mail";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { allow, MAIL_LIMIT } from "@/lib/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const letter = z.object({
  wedding: z.uuid(),
  id: z.string().min(1).max(100),
  to: z.email(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().min(1).max(20_000),
});

const UNCLEAR = "This one is going out from another device, or we could not tell whether it went. Check your Sent folder, then mark it sent or send it from there.";

/**
 * One email, from the signed-in person's own account, because they pressed
 * Send in To send. Signed-in people only: nothing else, Claude and Charis
 * included, can reach this.
 */
export async function POST(request: Request) {
  try {
    const user = await currentUser();
    const admin = adminDocumentsClient();
    if (!user || !admin) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (!allow(`mail:send:${user.id}`, MAIL_LIMIT)) {
      return NextResponse.json({ error: "That's a lot of email for one day. Try again tomorrow." }, { status: 429 });
    }
    const body = check(letter, await request.json().catch(() => null));
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });

    const { data, error } = await admin.from("mail_accounts").select("provider, email, token").eq("user_id", user.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data || !isProvider(data.provider)) return NextResponse.json({ error: "Connect Gmail or Outlook on your account page first." }, { status: 409 });

    const { wedding, id, ...mail } = body.value;
    if (!(await isOnWedding(admin, user.id, wedding))) return NextResponse.json({ error: "That is not a wedding you are on." }, { status: 404 });

    // Claim the message first: the same one pressed on two devices at once goes once.
    const { error: claimError } = await admin.from("mail_sends").insert({ wedding_id: wedding, message_id: id, sent_by: user.id });
    if (claimError?.code === "23505") {
      const { data: claim, error: readError } = await admin.from("mail_sends").select("sent").eq("wedding_id", wedding).eq("message_id", id).maybeSingle();
      if (readError) throw new Error(readError.message);
      if (claim?.sent) return NextResponse.json({ error: "This message has already been sent.", sent: true }, { status: 409 });
      return NextResponse.json({ error: UNCLEAR }, { status: 409 });
    }
    if (claimError) throw new Error(claimError.message);

    let kept: string;
    try {
      kept = await send(data.provider, open(data.token), { from: data.email, ...mail });
    } catch (error) {
      // It may have gone: keep the claim, so it is never sent twice.
      if (error instanceof MailUnclear) {
        requestLog(request).error({ err: error }, "[mail] no answer from the provider");
        return NextResponse.json({ error: UNCLEAR }, { status: 504 });
      }
      // It did not go: let it be pressed again.
      await admin.from("mail_sends").delete().eq("wedding_id", wedding).eq("message_id", id);
      throw error;
    }
    const { error: markError } = await admin.from("mail_sends").update({ sent: true }).eq("wedding_id", wedding).eq("message_id", id);
    if (markError) requestLog(request).error({ err: markError }, "[mail] sent, but not marked sent");
    // It went. A key not kept is logged, never reported as unsent: that would invite a second copy.
    // Only onto the account it went from, in case another was connected meanwhile.
    const { error: saveError } = await admin
      .from("mail_accounts")
      .update({ token: seal(kept) })
      .eq("user_id", user.id)
      .eq("provider", data.provider)
      .eq("email", data.email);
    if (saveError) requestLog(request).error({ err: saveError }, "[mail] sent, but the refreshed key was not kept");
    return NextResponse.json({});
  } catch (error) {
    requestLog(request).error({ err: error }, "[mail] POST /api/mail/send");
    return NextResponse.json({ error: "The email did not go. Try again, or send it from your phone." }, { status: 502 });
  }
}
