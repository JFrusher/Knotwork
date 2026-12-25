import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { check } from "@/lib/server/check";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { SIGNED_OFF, type Item, type Signoffs } from "@/lib/signoff/signoff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });

const item = z.enum(Object.keys(SIGNED_OFF) as [Item, ...Item[]]);
const sent = z.object({ wedding: z.uuid(), item, of: z.string().min(1).max(64).optional() });

async function signedIn(request: Request, run: (client: Client, user: string) => Promise<Response>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (request.method !== "GET" && !allow(`signoff:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, user.id);
  } catch (error) {
    requestLog(request).error({ err: error }, `[signoff] ${request.method} /api/signoff`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export const GET = (request: Request) =>
  signedIn(request, async (client, user) => {
    const wedding = z.uuid().safeParse(new URL(request.url).searchParams.get("wedding"));
    if (!wedding.success) return NextResponse.json({ error: "That is not a wedding." }, { status: 400 });
    // Throws for anyone not on the wedding, so the caller is in the list.
    const people = await accountsStore(client).peopleOf(wedding.data, user);
    const { data, error } = await client.from("wedding_signoffs").select("item, asked_at, approved_at, approved_of").eq("wedding_id", wedding.data);
    if (error) throw new Error(error.message);
    const named = await client.rpc("signoff_names", { p_wedding_id: wedding.data });
    if (named.error) throw new Error(named.error.message);
    const names = named.data as Array<{ item: Item; name: string | null }>;
    const reply: Signoffs = {
      role: people.find((person) => person.userId === user)!.role,
      planned: people.some((person) => person.role === "planner"),
      signoffs: (data as Array<{ item: Item; asked_at: string; approved_at: string | null; approved_of: string | null }>).map((row) => ({
        item: row.item,
        askedAt: row.asked_at,
        approvedAt: row.approved_at,
        approvedBy: names.find((one) => one.item === row.item)?.name ?? null,
        approvedOf: row.approved_of,
      })),
    };
    return NextResponse.json(reply, { headers: { "cache-control": "no-store" } });
  });

/** The database decides who may: the planner asks, one of the couple says yes. */
export const POST = (request: Request) =>
  signedIn(request, async (client) => {
    const input = check(sent, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { wedding, item, of } = input.value;
    const { error } =
      of === undefined
        ? await client.rpc("ask_signoff", { p_wedding_id: wedding, p_item: item })
        : await client.rpc("approve_signoff", { p_wedding_id: wedding, p_item: item, p_of: of });
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });
