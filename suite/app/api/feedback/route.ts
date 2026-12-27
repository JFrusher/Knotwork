import { NextResponse } from "next/server";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { feedbackSchema, TOPICS } from "@/lib/feedback/schema";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { notify } from "@/lib/server/ntfy";
import { allow, FEEDBACK_LIMIT } from "@/lib/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Anyone can leave feedback, signed in or not: nothing in Knotwork needs an account. Limited per address. */
export async function POST(request: Request) {
  try {
    // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`feedback:${caller}`, FEEDBACK_LIMIT)) {
      return NextResponse.json({ error: "That is a lot of feedback. Please try again later." }, { status: 429 });
    }
    const input = check(feedbackSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const admin = adminDocumentsClient();
    if (!admin) return NextResponse.json({ error: "Feedback is not set up on this deployment." }, { status: 501 });
    const user = await currentUser();
    const { error } = await admin.from("feedback").insert({ ...input.value, user_id: user?.id ?? null });
    if (error) throw new Error(error.message);
    // Stars and topic only: the words can name a guest, and ntfy.sh is someone else's server.
    const { rating, topic } = input.value;
    await notify({ title: "New feedback", message: `${rating} of 5 stars, about ${TOPICS[topic]}` }).catch((err: unknown) =>
      // It is saved, so the sender is not told it failed.
      requestLog(request).error({ err }, "[feedback] phone alert failed"),
    );
    return new Response(null, { status: 204 });
  } catch (error) {
    requestLog(request).error({ err: error }, "[feedback] POST /api/feedback");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
