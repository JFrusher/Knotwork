import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { requestLog } from "@/lib/server/log";

/**
 * Once a night, writes each wedding's anonymous counts (see
 * 20261221000001_usage_counts.sql). Same credential rule as the retention
 * sweep: no `CRON_SECRET`, no run.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { CRON_SECRET } = env();
  if (!CRON_SECRET) return NextResponse.json({ error: "No snapshot is configured." }, { status: 501 });

  const presented = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ error: "No." }, { status: 401 });
  }

  const admin = adminDocumentsClient();
  if (!admin) return NextResponse.json({ error: "No backend." }, { status: 501 });

  // Must match vercel.json. A snapshot that stops running is noticed in Sentry.
  const monitorSlug = "usage-snapshot";
  const checkInId = Sentry.captureCheckIn(
    { monitorSlug, status: "in_progress" },
    // Vercel's free plan starts a cron up to an hour late, which is not a missed run.
    { schedule: { type: "crontab", value: "23 3 * * *" }, timezone: "UTC", checkinMargin: 60 },
  );
  // A throw (network) must close the check-in as an error too, not leave it open.
  const { data, error } = await Promise.resolve(admin.rpc("snapshot_usage")).catch((err: unknown) => ({ data: null, error: err }));
  if (error) requestLog(request).error({ err: error }, "[Knotwork] usage snapshot failed");
  else requestLog(request).info({ weddings: data }, "[Knotwork] usage snapshot");
  Sentry.captureCheckIn({ checkInId, monitorSlug, status: error ? "error" : "ok" });
  await Sentry.flush(2000);
  return error ? NextResponse.json({ error: "The snapshot failed." }, { status: 503 }) : NextResponse.json({ weddings: data });
}
