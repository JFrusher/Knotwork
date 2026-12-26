import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { requestLog } from "@/lib/server/log";
import { notify } from "@/lib/server/ntfy";

/**
 * Sentry calls this when an alert fires. The report it posts is never read or
 * passed on: the phone gets fixed words, and Sentry holds the detail.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { NTFY_TOPIC } = env();
  if (!NTFY_TOPIC) return NextResponse.json({ error: "No alerts are configured." }, { status: 501 });

  const presented = Buffer.from(new URL(request.url).searchParams.get("key") ?? "");
  const expected = Buffer.from(NTFY_TOPIC);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ error: "No." }, { status: 401 });
  }

  try {
    await notify({ title: "Knotwork error", message: "Sentry has a new problem: https://knotwork.sentry.io/issues/" });
    return new Response(null, { status: 204 });
  } catch (err) {
    // Not log.error: that reports to Sentry, which would call this again.
    requestLog(request).warn({ err }, "[Knotwork] crash alert failed");
    return NextResponse.json({ error: "The alert failed." }, { status: 503 });
  }
}
