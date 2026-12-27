import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { sweepAbandonedDocuments } from "@/lib/documents/handlers";
import { adminDocumentsClient, documentStore } from "@/lib/documents/supabaseStore";
import { sweepHelperLinks } from "@/lib/helpers/supabaseStore";
import { sweepRsvp } from "@/lib/rsvp/supabaseStore";
import { sweepSiteLinks } from "@/lib/site/supabaseStore";
import { requestLog } from "@/lib/server/log";

/**
 * Retention, once a day: account weddings nobody has written to inside the
 * period the Privacy Policy states, helpers' and RSVP links (and the answers) and websites that have run out (the
 * read already refuses them; this tidies the rows away). It deletes
 * unattended, so everything about it is written to fail closed.
 *
 * No `CRON_SECRET` means every request is refused, including Vercel's. An
 * endpoint that deletes and has no credential configured must do nothing rather
 * than trust its caller.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { CRON_SECRET } = env();
  if (!CRON_SECRET) {
    return NextResponse.json({ error: "No sweep is configured." }, { status: 501 });
  }

  const presented = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ error: "No." }, { status: 401 });
  }

  const adminClient = adminDocumentsClient();
  if (!adminClient) return NextResponse.json({ error: "No backend." }, { status: 501 });

  // A Sentry cron monitor, so a sweep that stops running is noticed. The
  // schedule must match vercel.json; Sentry creates the monitor on first check-in.
  const monitorSlug = "retention-sweep";
  const checkInId = Sentry.captureCheckIn(
    { monitorSlug, status: "in_progress" },
    // Vercel's free plan starts a cron up to an hour late, which is not a missed run.
    { schedule: { type: "crontab", value: "17 3 * * *" }, timezone: "UTC", checkinMargin: 60 },
  );
  const response = await sweep(request, adminClient);
  Sentry.captureCheckIn({ checkInId, monitorSlug, status: response.ok ? "ok" : "error" });
  // Vercel freezes the function once it answers; without this the check-in is lost.
  await Sentry.flush(2000);
  return response;
}

async function sweep(request: Request, adminClient: NonNullable<ReturnType<typeof adminDocumentsClient>>) {
  try {
    const { deleted, failures } = await sweepAbandonedDocuments(documentStore(adminClient));
    const helperLinks = await sweepHelperLinks(adminClient);
    const rsvpLinks = await sweepRsvp(adminClient);
    const siteLinks = await sweepSiteLinks(adminClient);
    // Counts only: ids identify rows, and a log is no place for them.
    requestLog(request).info({ deleted: deleted.length, failed: failures.length, helperLinks, rsvpLinks, siteLinks }, "[Knotwork] retention sweep");
    if (failures.length > 0) {
      for (const err of failures) requestLog(request).error({ err }, "[Knotwork] retention sweep: a wedding was not deleted");
      return NextResponse.json({ error: "Some weddings were not deleted.", deleted: deleted.length, failed: failures.length, helperLinks, rsvpLinks, siteLinks }, { status: 503 });
    }
    return NextResponse.json({ deleted: deleted.length, helperLinks, rsvpLinks, siteLinks });
  } catch (cause) {
    // A failed sweep must be loud: it deletes, it runs unattended, and silence
    // here means data kept past the period the Privacy Policy states.
    requestLog(request).error({ err: cause }, "[Knotwork] retention sweep failed");
    return NextResponse.json({ error: "The sweep failed." }, { status: 503 });
  }
}
