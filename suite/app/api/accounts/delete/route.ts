import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { env, accountsConfigured } from "@/lib/env";
import { deleteAccountHandler } from "@/lib/accounts/handlers";
import { retiresWhenLeft } from "@/lib/accounts/store";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { removeAllFiles } from "@/lib/planner/files";
import { removeWeddingFiles } from "@/lib/documents/weddingFiles";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { allow, CREATE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    return await deleteAccount();
  } catch (error) {
    // See the note in `../wedding/route.ts`.
    requestLog(request).error({ err: error }, "[accounts] POST /api/accounts/delete");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

async function deleteAccount() {
  if (!accountsConfigured()) {
    return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  if (!allow(`accounts:delete:${user.id}`, CREATE_LIMIT)) {
    return NextResponse.json({ error: "Too many requests. Wait a while and try again." }, { status: 429 });
  }

  const client = await serverClient();
  if (!client) {
    return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
  }

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env();
  // Checked before anything is removed: deleting the account itself needs the
  // service-role key (an admin operation; no RLS policy could grant it to a
  // user acting on themselves), and so does clearing the wedding's files.
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Accounts cannot be deleted on this deployment." }, { status: 500 });
  }
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // A wedding goes with its last member, but its uploaded files are in Storage,
  // which no cascade reaches: so they go first, while the wedding can still be
  // found if this fails and is tried again.
  const accounts = accountsStore(client);
  for (const { weddingId } of await accounts.membershipsOf(user.id)) {
    if (retiresWhenLeft(await accounts.membersOf(weddingId), user.id)) await removeWeddingFiles(admin, weddingId);
  }

  await removeAllFiles(admin, user.id);

  // Membership/wedding cleanup, as the user's own session — then the actual
  // auth.users row. If this second step fails, the account keeps existing with
  // no wedding attached — a degraded state, not data loss.
  const reply = await deleteAccountHandler(accounts, user.id);
  if (reply.status !== 200) return NextResponse.json(reply.body, { status: reply.status });

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    return NextResponse.json(
      { error: `Your wedding data was removed, but the account itself could not be deleted: ${error.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({}, { status: 200 });
}
