import { NextResponse } from "next/server";
import { z } from "zod";
import { asAccount, fail } from "@/lib/server/asAccount";
import { check } from "@/lib/server/check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const which = z.object({ account: z.string().min(1), id: z.uuid() });

/** A planner's link for one quote: whether there is one, and whether it has been accepted. */
export const GET = (request: Request) =>
  asAccount(request, check(which, Object.fromEntries(new URL(request.url).searchParams)), async (client, { id }) => {
    const { data, error } = await client.from("quote_links").select("token, accepted_name, accepted_at, accepted_version").eq("bill_id", id).maybeSingle();
    if (error) throw new Error(error.message);
    const link = data as { token: string; accepted_name: string | null; accepted_at: string | null; accepted_version: number | null } | null;
    return NextResponse.json(
      { link: link && { token: link.token, acceptedName: link.accepted_name, acceptedAt: link.accepted_at, acceptedVersion: link.accepted_version } },
      { headers: { "cache-control": "no-store" } },
    );
  });

export async function POST(request: Request) {
  return asAccount(request, check(which, await request.json().catch(() => null)), async (client, { account, id }) => {
    const { error } = await client.from("quote_links").insert({ bill_id: id, owner: account });
    // Already there is as good as made.
    if (error && error.code !== "23505") throw new Error(error.message);
    return NextResponse.json({});
  });
}

export async function DELETE(request: Request) {
  return asAccount(request, check(which, await request.json().catch(() => null)), async (client, { id }) => {
    const { data, error } = await client.from("quote_links").delete().eq("bill_id", id).select("bill_id");
    if (error) throw new Error(error.message);
    return data.length ? NextResponse.json({}) : fail("They have accepted it, so the link stays. Reload the page.", 409);
  });
}
