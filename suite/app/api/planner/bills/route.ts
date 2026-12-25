import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { billSchema, nextNumber, paymentSchema, totals, type Bill } from "@/lib/planner/bills";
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

/** With `?id=`, one bill; with `?client=`, the list for that client; with `?all=invoices`, every invoice. */
export const GET = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const query = check(z.union([z.object({ id: z.uuid() }), z.object({ client: z.uuid() }), z.object({ all: z.literal("invoices") })]), Object.fromEntries(new URL(request.url).searchParams));
    if (!query.ok) return bad(query.error);
    if ("id" in query.value) {
      const { data, error } = await client
        .from("planner_bills")
        .select("id, version, content, client:planner_clients(contact:content->>contact)")
        .eq("owner", owner)
        .eq("id", query.value.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "That quote or invoice is not here." }, { status: 404 });
      const row = data as unknown as Row & { client: { contact: string | null } };
      return NextResponse.json({ account: owner, id: row.id, version: row.version, contact: row.client.contact ?? "", content: billSchema.parse(row.content) });
    }
    if ("all" in query.value) {
      const { data, error } = await client.from("planner_bills").select("id, version, content").eq("owner", owner).eq("content->>kind", "invoice").order("created_at");
      if (error) throw new Error(error.message);
      const invoices = (data as Row[]).map((row) => {
        const { number, date, due, to, paid, ...rest } = billSchema.parse(row.content);
        return { number, date, due, to, paid, ...totals(rest) };
      });
      return NextResponse.json({ account: owner, invoices });
    }
    const { data, error } = await client
      .from("planner_bills")
      .select("id, version, content, link:quote_links(accepted_at)")
      .eq("owner", owner)
      .eq("client_id", query.value.client)
      .order("created_at");
    if (error) throw new Error(error.message);
    const bills = (data as unknown as Array<Row & { link: { accepted_at: string | null } | null }>).map((row) => {
      const content = billSchema.parse(row.content);
      return { id: row.id, accepted: Boolean(row.link?.accepted_at), kind: content.kind, number: content.number, paid: content.paid, total: totals(content).total };
    });
    return NextResponse.json({ bills });
  });

const starting = z.union([
  z.object({ account, client: z.uuid(), kind: billSchema.shape.kind, date: billSchema.shape.date, to: billSchema.shape.to }),
  /** An invoice made from a quote. */
  z.object({ account, from: z.uuid(), date: billSchema.shape.date }),
]);

/** A new one, empty or made from a quote. Quotes and invoices are numbered apart. */
export const POST = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(starting, await request.json().catch(() => null));
    if (!input.ok) return bad(input.error);
    if (input.value.account !== owner) return otherAccount();
    const { date } = input.value;
    let clientId: string;
    let start: Pick<Bill, "kind" | "to" | "lines" | "vat" | "notes" | "payLink"> & { deposit?: number };
    const kept = await client.from("planner_payment").select("content").eq("owner", owner).maybeSingle();
    if (kept.error) throw new Error(kept.error.message);
    const paid = kept.data ? paymentSchema.parse((kept.data as { content: unknown }).content) : { details: "", link: "" };
    if ("from" in input.value) {
      const quote = await client.from("planner_bills").select("client_id, content, link:quote_links(accepted_content)").eq("owner", owner).eq("id", input.value.from).maybeSingle();
      if (quote.error) throw new Error(quote.error.message);
      if (!quote.data) return NextResponse.json({ error: "That quote is not here." }, { status: 404 });
      const row = quote.data as unknown as { client_id: string; content: unknown; link: { accepted_content: unknown } | null };
      const { kind, to, lines, vat, notes, deposit } = billSchema.parse(row.link?.accepted_content ?? row.content);
      if (kind !== "quote") return NextResponse.json({ error: "That quote is not here." }, { status: 404 });
      clientId = row.client_id;
      if ([notes, paid.details].join("\n\n").length > 5000) return bad("The quote's notes and your payment details are too long together. Shorten the quote's notes first.");
      // The quote's own notes are kept; how to pay is added below them.
      start = { kind: "invoice", to, lines, vat, deposit, notes: [notes, paid.details].filter(Boolean).join("\n\n"), payLink: paid.link };
    } else {
      const { kind, to } = input.value;
      const invoice = kind === "invoice";
      clientId = input.value.client;
      start = { kind, to, lines: [{ text: "", amount: 0 }], vat: 0, notes: invoice ? paid.details : "", payLink: invoice ? paid.link : "" };
    }
    const { data, error } = await client.from("planner_bills").select("number:content->>number").eq("owner", owner).eq("content->>kind", start.kind);
    if (error) throw new Error(error.message);
    const number = nextNumber(
      (data as Array<{ number: string }>).map((row) => row.number),
      date.slice(0, 4),
    );
    const content = billSchema.parse({ ...start, date, number, due: "", paid: false });
    const added = await client.from("planner_bills").insert({ owner, client_id: clientId, content }).select("id").single();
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
