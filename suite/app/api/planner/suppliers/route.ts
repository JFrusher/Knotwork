import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { removeClientFiles } from "@/lib/planner/files";
import { supplierRecordSchema, supplierSchema } from "@/lib/planner/suppliers";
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
    if (request.method !== "GET" && !allow(`planner:suppliers:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, user.id);
  } catch (error) {
    requestLog(request).error({ err: error }, `[planner] ${request.method} /api/planner/suppliers`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export const GET = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const { data, error } = await client.from("planner_suppliers").select("id, name, tag, phone, email, rating, notes").eq("owner", owner).order("name");
    if (error) throw new Error(error.message);
    return NextResponse.json({ suppliers: data, account: owner }, { headers: { "cache-control": "no-store" } });
  });

export const POST = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(z.object({ account, suppliers: z.array(supplierSchema).min(1).max(200) }), await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    if (input.value.account !== owner) return otherAccount();
    // One entry per name: saving again brings their details up to date.
    const byName = new Map(input.value.suppliers.map((supplier) => [supplier.name, { owner, ...supplier }]));
    const { error } = await client.from("planner_suppliers").upsert([...byName.values()], { onConflict: "owner,name" });
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });

/** Their own rating and notes on one supplier. */
export const PUT = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(supplierRecordSchema.extend({ account, name: z.string() }), await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    if (input.value.account !== owner) return otherAccount();
    const { rating, notes, name } = input.value;
    const { data, error } = await client.from("planner_suppliers").update({ rating, notes }).eq("owner", owner).eq("name", name).select("id");
    if (error) throw new Error(error.message);
    if (!data.length) return NextResponse.json({ error: "That supplier is no longer in your address book." }, { status: 404 });
    return NextResponse.json({});
  });

export const DELETE = (request: Request) =>
  signedIn(request, async (client, owner) => {
    const input = check(z.object({ account, name: z.string() }), await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    if (input.value.account !== owner) return otherAccount();
    const found = await client.from("planner_suppliers").select("id").eq("owner", owner).eq("name", input.value.name).maybeSingle();
    if (found.error) throw new Error(found.error.message);
    // Storage has no cascade, so the files go first, while the record can still be found to try again.
    if (found.data) await removeClientFiles(client, owner, (found.data as { id: string }).id);
    const { error } = await client.from("planner_suppliers").delete().eq("owner", owner).eq("name", input.value.name);
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });
