import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { messagesSchema } from "@/lib/planner/couples";
import { check } from "@/lib/server/check";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

/** A page names the account it was opened under: another tab may have changed it since. */
const account = z.string().min(1);
const otherAccount = () => NextResponse.json({ error: "You are signed in to a different account now. Reload the page." }, { status: 409 });

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });

async function signedIn(request: Request, run: (client: Client, owner: string) => Promise<Response>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (request.method !== "GET" && !allow(`planner:messages:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, user.id);
  } catch (error) {
    requestLog(request).error({ err: error }, `[planner] ${request.method} /api/planner/messages`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export const GET = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const { data, error } = await client.from("planner_messages").select("content").eq("owner", owner).maybeSingle();
    if (error) throw new Error(error.message);
    const kept = (data as { content: unknown } | null)?.content;
    const { messages } = kept ? messagesSchema.parse(kept) : { messages: [] };
    return NextResponse.json({ messages, account: owner }, { headers: { "cache-control": "no-store" } });
  });

export const PUT = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(z.object({ account }).extend(messagesSchema.shape), await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    if (input.value.account !== owner) return otherAccount();
    const { error } = await client.from("planner_messages").upsert({ owner, content: { messages: input.value.messages } });
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });
