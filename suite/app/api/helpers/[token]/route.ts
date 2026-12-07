import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { tickSchema, tokenSchema } from "@/lib/helpers/schemas";
import { allow, SHARE_LIMIT } from "@/lib/server/rateLimit";
import { helperStore } from "@/lib/helpers/supabaseStore";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "Helper links are not set up on this deployment." }, { status: 501 });
const gone = () => NextResponse.json({ error: "This link is not live." }, { status: 404 });

/** What a helper's link fetches: their sheet, sealed, and what has been ticked. Nothing once taken down or run out. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const token = check(tokenSchema, (await params).token);
    if (!token.ok) return gone();
    const client = await serverClient();
    if (!client) return unconfigured();
    const store = helperStore(client);
    const sealed = await store.read(token.value);
    if (!sealed) return gone();
    return NextResponse.json({ ...sealed, ticks: await store.ticks(token.value) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    requestLog(request).error({ err: error }, "[helpers] GET /api/helpers/[token]");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** A helper ticks, or unticks, one of the day's jobs or shots from their link. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const token = check(tokenSchema, (await params).token);
    if (!token.ok) return gone();
    if (!allow(`helpers:tick:${token.value}`, SHARE_LIMIT)) {
      return NextResponse.json({ error: "That is a lot of ticks. Wait a little and try again." }, { status: 429 });
    }
    const body = check(tickSchema, await request.json().catch(() => null));
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
    const client = await serverClient();
    if (!client) return unconfigured();
    const store = helperStore(client);
    if (!(await store.read(token.value))) return gone();
    await store.tick(token.value, body.value.item, body.value.done);
    return NextResponse.json({ ticks: await store.ticks(token.value) });
  } catch (error) {
    requestLog(request).error({ err: error }, "[helpers] POST /api/helpers/[token]");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
