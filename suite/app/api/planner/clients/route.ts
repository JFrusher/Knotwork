import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { removeClientFiles } from "@/lib/planner/files";
import { listHandler, removeHandler, saveHandler } from "@/lib/planner/handlers";
import type { ClientStore } from "@/lib/planner/store";
import { clientStore } from "@/lib/planner/supabaseStore";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });

async function signedIn(request: Request, run: (store: ClientStore, owner: string) => Promise<{ status: number; body: unknown }>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (request.method !== "GET" && !allow(`planner:save:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    const reply = await run(clientStore(client), user.id);
    return NextResponse.json(reply.body, { status: reply.status });
  } catch (error) {
    requestLog(request).error({ err: error }, `[planner] ${request.method} /api/planner/clients`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** This planner's own client records. */
export const GET = (request: Request) => signedIn(request, listHandler);

/** Keep one record, new or changed. */
export const PUT = (request: Request) =>
  signedIn(request, async (store, owner) => saveHandler(store, owner, await request.json().catch(() => null)));

export const DELETE = (request: Request) =>
  signedIn(request, async (store, owner) => {
    const client = await serverClient();
    if (!client) throw new Error("Accounts are not set up on this deployment.");
    return removeHandler(store, owner, await request.json().catch(() => null), (id) => removeClientFiles(client, owner, id));
  });
