import { z } from "zod";
import { NextResponse } from "next/server";
import { countdownConfigured } from "@/lib/env";
import { currentUser } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { countdownOn, setCountdown } from "@/lib/countdown/store";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "Countdown emails are not set up on this deployment." }, { status: 501 });

/** Whether this account gets countdown emails. 501 when the deployment cannot send them, so the setting stays hidden. */
export async function GET(request: Request) {
  try {
    if (!countdownConfigured()) return unconfigured();
    const user = await currentUser();
    const admin = adminDocumentsClient();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (!admin) return unconfigured();
    return NextResponse.json({ on: await countdownOn(admin, user.id) });
  } catch (error) {
    requestLog(request).error({ err: error }, "[accounts] GET /api/accounts/countdown");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Turn them on or off. Off by default: nothing is sent until someone asks. */
export async function PUT(request: Request) {
  try {
    if (!countdownConfigured()) return unconfigured();
    const user = await currentUser();
    const admin = adminDocumentsClient();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (!user.email) return NextResponse.json({ error: "Add your email to your account first." }, { status: 400 });
    if (!admin) return unconfigured();
    const input = check(z.object({ on: z.boolean() }), await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    await setCountdown(admin, user.id, input.value.on);
    return NextResponse.json({ on: input.value.on });
  } catch (error) {
    requestLog(request).error({ err: error }, "[accounts] PUT /api/accounts/countdown");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
