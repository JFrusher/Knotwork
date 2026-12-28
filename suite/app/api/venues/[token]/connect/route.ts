import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, SHARE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { publishSchema, tokenSchema } from "@/lib/suppliers/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The couple's own sheet link: its key too, since the token alone opens nothing, and the sheet they just sent. */
const connectSchema = z.strictObject({ token: tokenSchema, key: publishSchema.shape.key, fingerprint: publishSchema.shape.fingerprint });

/** Put a wedding's sheet on the bookings of the venue whose page this is. */
export async function PUT(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
    const user = await currentUser();
    const client = await serverClient();
    if (!user || !client) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (!allow(`venues:connect:${user.id}`, SHARE_LIMIT)) {
      return NextResponse.json({ error: "Too many at once. Wait a while and try again." }, { status: 429 });
    }
    const venue = check(tokenSchema, (await params).token);
    const input = check(connectSchema, await request.json().catch(() => null));
    if (!venue.ok) return NextResponse.json({ error: "This link is not live." }, { status: 404 });
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { data, error } = await client.rpc("connect_venue", { p_venue: venue.value, p_token: input.value.token, p_key: input.value.key, p_fingerprint: input.value.fingerprint });
    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "This did not connect: your sheet changed on another device, or the venue’s page was taken down. Press Connect again." }, { status: 404 });
    return NextResponse.json({});
  } catch (error) {
    requestLog(request).error({ err: error }, "[venues] PUT /api/venues/[token]/connect");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
