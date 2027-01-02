import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { onVercel } from "@/lib/env";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { allow, VISIT_LIMIT } from "@/lib/server/rateLimit";
import { STEPS } from "@/lib/usage/steps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const visit = z.object({ step: z.enum(Object.keys(STEPS) as [string, ...string[]]), example: z.boolean() });
const done = () => new Response(null, { status: 204 });

/** Adds one to today's total for a step. People signed in and bots are left out. */
export async function POST(request: Request) {
  try {
    // A copy hosted anywhere else counts nothing, as with page analytics.
    if (!onVercel()) return done();
    // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`visit:${caller}`, VISIT_LIMIT)) return NextResponse.json({ error: "Too many." }, { status: 429 });
    const input = check(visit, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const agent = request.headers.get("user-agent") ?? "";
    if (/bot|crawl|spider|headless/i.test(agent)) return done();
    const admin = adminDocumentsClient();
    if (!admin) return NextResponse.json({ error: "No backend." }, { status: 501 });
    if (await currentUser()) return done();
    const { step, example } = input.value;
    const { error } = await admin.rpc("count_visit", { p_step: step, p_phone: /mobi/i.test(agent), p_example: example });
    if (error) throw new Error(error.message);
    return done();
  } catch (error) {
    requestLog(request).error({ err: error }, "[visits] POST /api/visits");
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
