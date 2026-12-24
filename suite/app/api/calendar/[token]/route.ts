import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { feedFile, feedSchema, feedTokenSchema } from "@/lib/calendar/feed";
import { check } from "@/lib/server/check";
import { allow, RSVP_READ_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gone = () => new NextResponse("This calendar link is not live.", { status: 404 });
// shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
const callerOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** What a planner's calendar app fetches. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return new NextResponse("Accounts are not set up on this deployment.", { status: 501 });
    // Before the token is looked at, so guessing tokens is as slow as asking.
    if (!allow(`calendar:${callerOf(request)}`, RSVP_READ_LIMIT)) return new NextResponse("Too many tries.", { status: 429 });
    const token = check(feedTokenSchema, (await params).token);
    if (!token.ok) return gone();
    const client = await serverClient();
    if (!client) throw new Error("No Supabase client.");
    const { data, error } = await client.rpc("planner_calendar_feed", { p_token: token.value });
    if (error) throw error;
    if (data === null) return gone();
    return new NextResponse(feedFile(feedSchema.parse(data), new Date()), {
      headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store" },
    });
  } catch (error) {
    requestLog(request).error({ err: error }, "[calendar] GET /api/calendar/[token]");
    return new NextResponse("Something went wrong. Please try again.", { status: 500 });
  }
}
