import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { createInviteHandler } from "@/lib/accounts/handlers";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { check, inviteSchema } from "@/lib/accounts/schemas";
import { allow, INVITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () =>
  NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
const unauthenticated = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });
const throttled = () =>
  NextResponse.json({ error: "Too many requests. Wait a while and try again." }, { status: 429 });

/** See the note in `../wedding/route.ts`: an uncaught throw here becomes an HTML 500 the UI can't parse. */
const failed = (request: Request, error: unknown) => {
  requestLog(request).error({ err: error }, "[accounts] POST /api/accounts/invite");
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

export async function POST(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();

    if (!allow(`accounts:invite:${user.id}`, INVITE_LIMIT)) return throttled();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "That was not JSON." }, { status: 400 });
    }

    const input = check(inviteSchema, body);
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

    const client = await serverClient();
    if (!client) return unconfigured();

    const { weddingId, role } = input.value;
    const reply = await createInviteHandler(accountsStore(client), weddingId, user.id, null, role);
    return NextResponse.json(reply.body, { status: reply.status });
  } catch (error) {
    return failed(request, error);
  }
}
