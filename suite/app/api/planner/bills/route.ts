import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { billSchema, nextNumber, totals } from "@/lib/planner/bills";
import { check } from "@/lib/server/check";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

/** A page names the account it was opened under: another tab may have changed it since. */
const account = z.string().min(1);
const otherAccount = () => NextResponse.json({ error: "You are signed in to a different account now. Reload the page." }, { status: 409 });
const changed = () => NextResponse.json({ error: "This changed in another tab. Reload the page to see it." }, { status: 409 });
const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

async function signedIn(request: Request, run: (client: Client, owner: string) => Promise<Response>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (request.method !== "GET" && !allow(`planner:bills:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, user.id);
  } catch (error) {
    requestLog(request).error({ err: error }, `[planner] ${request.method} /api/planner/bills`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

interface Row {
  id: string;
  version: number;
  content: unknown;
}

/** With `?id=`, one bill; with `?client=`, the list for that client. */
export const GET = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const query = check(z.union([z.object({ id: z.uuid() }), z.object({ client: z.uuid() })]), Object.fromEntries(new URL(request.url).searchParams));
    if (!query.ok) return bad(query.error);
    const table = client.from("planner_bills").select("id, version, content").eq("owner", owner);
    if ("id" in query.value) {
      const { data, error } = await table.eq("id", query.value.id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "That quote or invoice is not here." }, { status: 404 });
      const row = data as Row;
      return NextResponse.json({ account: owner, id: row.id, version: row.version, content: billSchema.parse(row.content) });
    }
    const { data, error } = await table.eq("client_id", query.value.client).order("created_at");
    if (error) throw new Error(error.message);
    const bills = (data as Row[]).map((row) => {
      const content = billSchema.parse(row.content);
      return { id: row.id, kind: content.kind, number: content.number, paid: content.paid, total: totals(content).total };
    });
    return NextResponse.json({ bills });
  });

/** A new, empty one. Quotes and invoices are numbered apart. */
export const POST = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(
      z.object({ account, client: z.uuid(), kind: billSchema.shape.kind, date: billSchema.shape.date, to: billSchema.shape.to }),
      await request.json().catch(() => null),
    );
    if (!input.ok) return bad(input.error);
    if (input.value.account !== owner) return otherAccount();
    const { kind, date, to } = input.value;
    const { data, error } = await client.from("planner_bills").select("number:content->>number").eq("owner", owner).eq("content->>kind", kind);
    if (error) throw new Error(error.message);
    const content = billSchema.parse({
      kind,
      date,
      to,
      number: nextNumber(
        (data as Array<{ number: string }>).map((row) => row.number),
        date.slice(0, 4),
      ),
      due: "",
      lines: [{ text: "", amount: 0 }],
      vat: 0,
      notes: "",
      paid: false,
    });
    const added = await client.from("planner_bills").insert({ owner, client_id: input.value.client, content }).select("id").single();
    // Row-level security refuses a bill under a record that has gone.
    if (added.error?.code === "42501") return NextResponse.json({ error: "That client record has gone. Reload the page." }, { status: 409 });
    // Another tab took this number between the reading and the writing.
    if (added.error?.code === "23505") return NextResponse.json({ error: "Another tab made one just now. Try again." }, { status: 409 });
    if (added.error) throw new Error(added.error.message);
    return NextResponse.json({ id: (added.data as { id: string }).id });
  });

export const PUT = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(z.object({ account, id: z.uuid(), version: z.number().int().min(1), content: billSchema }), await request.json().catch(() => null));
    if (!input.ok) return bad(input.error);
    if (input.value.account !== owner) return otherAccount();
    const { id, version, content } = input.value;
    const { data, error } = await client
      .from("planner_bills")
      .update({ content, version: version + 1 })
      .eq("owner", owner)
      .eq("id", id)
      .eq("version", version)
      .select("id");
    if (error?.code === "23505") return NextResponse.json({ error: `You already have a ${content.kind} with that number.` }, { status: 409 });
    if (error) throw new Error(error.message);
    return data.length ? NextResponse.json({ version: version + 1 }) : changed();
  });

export const DELETE = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(z.object({ account, id: z.uuid(), version: z.number().int() }), await request.json().catch(() => null));
    if (!input.ok) return bad(input.error);
    if (input.value.account !== owner) return otherAccount();
    const { data, error } = await client.from("planner_bills").delete().eq("owner", owner).eq("id", input.value.id).eq("version", input.value.version).select("id");
    if (error) throw new Error(error.message);
    return data.length ? NextResponse.json({}) : changed();
  });
