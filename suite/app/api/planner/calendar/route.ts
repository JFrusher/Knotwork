import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

/** Answers with the token of the planner's own calendar link, or null when there is none. */
async function signedIn(request: Request, run?: (client: Client, owner: string) => Promise<void>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (run && !allow(`planner:calendar:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many tries. Wait a while and try again." }, { status: 429 });
    }
    // The page's account, so a sign-in in another tab cannot stop or show the wrong person's link.
    if (new URL(request.url).searchParams.get("account") !== user.id) {
      return NextResponse.json({ error: "You are signed in to a different account now. Reload the page." }, { status: 409 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    await run?.(client, user.id);
    const { data, error } = await client.from("planner_calendar").select("token").maybeSingle();
    if (error) throw error;
    return NextResponse.json({ token: data?.token ?? null }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    requestLog(request).error({ err: error }, `[planner] ${request.method} /api/planner/calendar`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export const GET = (request: Request) => signedIn(request);

/** Make a link, keeping the one already there. */
export const POST = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const { error } = await client.from("planner_calendar").upsert({ owner }, { onConflict: "owner", ignoreDuplicates: true });
    if (error) throw error;
  });

/** Stop the link: what subscribed to it gets nothing more, and the next one is new. */
export const DELETE = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const { error } = await client.from("planner_calendar").delete().eq("owner", owner);
    if (error) throw error;
  });
