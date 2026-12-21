import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { submitSchema, tokenSchema } from "@/lib/rsvp/schemas";
import { allow, RSVP_DEVICE_LIMIT, RSVP_GUEST_LIMIT, RSVP_LINK_LIMIT, RSVP_READ_LIMIT } from "@/lib/server/rateLimit";
import { rsvpStore } from "@/lib/rsvp/supabaseStore";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "RSVP links are not set up on this deployment." }, { status: 501 });
const gone = () => NextResponse.json({ error: "This link is not live." }, { status: 404 });
// shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
const callerOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** What a guest's link fetches: the sealed form and whether it has closed. Nothing once taken down or run out. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    // Before the token is looked at, so guessing tokens is as slow as asking.
    if (!allow(`rsvp:read:${callerOf(request)}`, RSVP_READ_LIMIT)) {
      return NextResponse.json({ error: "Too many tries. Wait a little and try again." }, { status: 429 });
    }
    const token = check(tokenSchema, (await params).token);
    if (!token.ok) return gone();
    const client = await serverClient();
    if (!client) return unconfigured();
    const form = await rsvpStore(client).read(token.value);
    if (!form) return gone();
    return NextResponse.json(form, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    requestLog(request).error({ err: error }, "[rsvp] GET /api/rsvp/[token]");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** A guest's answer, sealed in their browser. It is sealed with a key the server also holds, but it never opens it, so it checks only size, deadline and caps. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const caller = callerOf(request);
    // Before the token is looked at: a made-up token must still cost the caller.
    if (!allow(`rsvp:submit-device:${caller}`, RSVP_DEVICE_LIMIT)) {
      return NextResponse.json({ error: "That is a lot of answers. Wait a little and try again." }, { status: 429 });
    }
    const token = check(tokenSchema, (await params).token);
    if (!token.ok) return gone();
    // The device first: one device over its own limit must not spend the link's budget for everyone else.
    if (!allow(`rsvp:submit:${token.value}:${caller}`, RSVP_GUEST_LIMIT) || !allow(`rsvp:submit:${token.value}`, RSVP_LINK_LIMIT)) {
      return NextResponse.json({ error: "That is a lot of answers. Wait a little and try again." }, { status: 429 });
    }
    const body = check(submitSchema, await request.json().catch(() => null));
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
    const client = await serverClient();
    if (!client) return unconfigured();
    const result = await rsvpStore(client).submit(token.value, body.value);
    if (result === "gone") return gone();
    if (result === "closed") return NextResponse.json({ error: "This RSVP has closed. Please ask the couple." }, { status: 403 });
    if (result === "full") return NextResponse.json({ error: "This RSVP cannot take more answers. Please ask the couple." }, { status: 429 });
    if (result === "slow") return NextResponse.json({ error: "Answers are coming in very fast. Wait a minute and try again." }, { status: 429 });
    return NextResponse.json({});
  } catch (error) {
    requestLog(request).error({ err: error }, "[rsvp] POST /api/rsvp/[token]");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
