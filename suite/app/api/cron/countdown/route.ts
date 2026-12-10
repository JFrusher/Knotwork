import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { countdownConfigured, env, siteUrl } from "@/lib/env";
import { countdownEmail, countdownScope } from "@/lib/countdown/email";
import { sendCountdown } from "@/lib/countdown/send";
import { markSent, stillOn, subscribers, weddingOf } from "@/lib/countdown/store";
import { adminDocumentsClient, documentStore } from "@/lib/documents/supabaseStore";
import { requestLog } from "@/lib/server/log";

/**
 * Countdown emails, once a day, to accounts that turned them on. Same
 * credential as the sweep: no `CRON_SECRET`, no run. No sender configured is a
 * 501, not a silent skip, so a missing key cannot look like a quiet day.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { CRON_SECRET } = env();
  if (!CRON_SECRET) return NextResponse.json({ error: "No countdown run is configured." }, { status: 501 });

  const presented = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ error: "No." }, { status: 401 });
  }

  const admin = adminDocumentsClient();
  if (!admin || !countdownConfigured()) return NextResponse.json({ error: "Countdown email is not configured." }, { status: 501 });

  const log = requestLog(request);
  const today = new Date().toISOString().slice(0, 10);
  const origin = siteUrl();
  const documents = documentStore(admin);
  let sent = 0;
  let failed = 0;
  try {
    for (const sub of await subscribers(admin)) {
      try {
        const weddingId = await weddingOf(admin, sub.userId);
        if (!weddingId) continue;
        const record = await documents.getDocument(weddingId);
        if (!record) continue;
        const unsubscribeUrl = `${origin}/api/countdown/unsubscribe?token=${sub.token}`;
        const scope = countdownScope(weddingId, record.document);
        const email = countdownEmail(record.document, today, sub.lastScope === scope ? sub.lastMilestone : null, origin, unsubscribeUrl);
        if (!email) continue;
        const { data, error } = await admin.auth.admin.getUserById(sub.userId);
        if (error) throw new Error(error.message);
        if (!data.user.email) continue;
        if (!(await stillOn(admin, sub.token))) continue;
        await sendCountdown({ ...email, to: data.user.email, unsubscribeUrl, key: `countdown-${sub.userId}-${email.milestone}` });
        await markSent(admin, sub.userId, email.milestone, scope);
        sent++;
      } catch (err) {
        // Ids identify people; the log gets the error and a count only.
        failed++;
        log.error({ err }, "[Knotwork] countdown email failed");
      }
    }
  } catch (err) {
    log.error({ err }, "[Knotwork] countdown run failed");
    return NextResponse.json({ error: "The countdown run failed." }, { status: 503 });
  }
  log.info({ sent, failed }, "[Knotwork] countdown emails");
  if (failed > 0) return NextResponse.json({ error: "Some emails were not sent.", sent, failed }, { status: 503 });
  return NextResponse.json({ sent });
}
