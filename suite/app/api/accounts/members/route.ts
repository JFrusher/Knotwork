import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { accountsConfigured, env } from "@/lib/env";
import { removeWeddingFiles } from "@/lib/documents/weddingFiles";
import { peopleHandler, removeMemberHandler } from "@/lib/accounts/handlers";
import { retiresWhenLeft } from "@/lib/accounts/store";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { check, removeMemberSchema } from "@/lib/accounts/schemas";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () =>
  NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
const unauthenticated = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });
/** See `../weddings/route.ts`: an uncaught throw becomes an HTML 500 the UI can't parse. */
const failed = (request: Request, where: string, error: unknown) => {
  requestLog(request).error({ err: error }, `[accounts] ${where}`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

/** Who has access to `?wedding=`: the couple and their planner, with addresses. */
export async function GET(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();
    const client = await serverClient();
    if (!client) return unconfigured();

    const weddingId = new URL(request.url).searchParams.get("wedding") ?? "";
    const reply = await peopleHandler(accountsStore(client), weddingId, user.id);
    return NextResponse.json(reply.body, { status: reply.status });
  } catch (error) {
    return failed(request, "GET /api/accounts/members", error);
  }
}

/** Leave a wedding, or — one of the couple — remove its planner. */
export async function DELETE(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();

    const input = check(removeMemberSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

    const client = await serverClient();
    if (!client) return unconfigured();

    const accounts = accountsStore(client);
    const { weddingId, userId, renewLinks } = input.value;
    // The last one out takes the wedding with them, and its uploaded files,
    // which no cascade reaches, go first (as in `../delete`).
    if (userId === user.id && retiresWhenLeft(await accounts.membersOf(weddingId), userId)) {
      const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env();
      if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
        return NextResponse.json({ error: "A wedding cannot be deleted on this deployment." }, { status: 500 });
      }
      await removeWeddingFiles(createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY), weddingId);
    }
    const reply = await removeMemberHandler(accounts, weddingId, user.id, userId, renewLinks);
    return NextResponse.json(reply.body, { status: reply.status });
  } catch (error) {
    return failed(request, "DELETE /api/accounts/members", error);
  }
}
