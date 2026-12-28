import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, LIBRARY_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { venuePageSchema } from "@/lib/venues/page";
import { lastThirtyDays } from "@/lib/partners/counts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const failed = (request: Request, where: string, error: unknown) => {
  requestLog(request).error({ err: error }, `[venues] ${where}`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

async function owner() {
  if (!accountsConfigured()) return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
  const user = await currentUser();
  const client = await serverClient();
  if (!user || !client) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return { id: user.id, client };
}

/** This account's venue page, or null. */
export async function GET(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    const { data, error } = await who.client.from("venue_pages").select("token, content, hidden, updated_at").eq("owner", who.id).maybeSingle();
    if (error) throw new Error(error.message);
    return NextResponse.json({ page: data, counts: await lastThirtyDays(who.client, who.id, "venue") });
  } catch (error) {
    return failed(request, "GET /api/venues", error);
  }
}

/** Publish the page, or replace what its link shows. `if-match` is when the page this was typed over was last saved; none, when there was no page. */
export async function PUT(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    if (!allow(`venues:publish:${who.id}`, LIBRARY_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const content = check(venuePageSchema, await request.json().catch(() => null));
    if (!content.ok) return NextResponse.json({ error: content.error }, { status: 400 });
    // Not an upsert: that would need the right to write `owner` on a row already there.
    const row = { content: content.value, updated_at: new Date().toISOString() };
    const elsewhere = () => NextResponse.json({ error: "Your page was changed in another window. Reload this one to see it, then make your change." }, { status: 409 });
    const over = request.headers.get("if-match");
    if (over) {
      const updated = await who.client.from("venue_pages").update(row).eq("owner", who.id).eq("updated_at", over).select("token, hidden, updated_at");
      if (updated.error) throw new Error(updated.error.message);
      return updated.data.length > 0 ? NextResponse.json(updated.data[0]) : elsewhere();
    }
    const inserted = await who.client.from("venue_pages").insert({ owner: who.id, ...row }).select("token, hidden, updated_at").single();
    // One page an account: there is one already, which this window did not know of.
    if (inserted.error?.code === "23505") return elsewhere();
    if (inserted.error) throw new Error(inserted.error.message);
    return NextResponse.json(inserted.data);
  } catch (error) {
    return failed(request, "PUT /api/venues", error);
  }
}

const hiddenSchema = z.strictObject({ hidden: z.boolean() });

/** Hide the page, or show it again. Its link stays the same. */
export async function PATCH(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    const input = check(hiddenSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { data, error } = await who.client.from("venue_pages").update(input.value).eq("owner", who.id).select("token");
    if (error) throw new Error(error.message);
    if (data.length === 0) return NextResponse.json({ error: "There is no page to hide." }, { status: 404 });
    return NextResponse.json(input.value);
  } catch (error) {
    return failed(request, "PATCH /api/venues", error);
  }
}

/** Take the page down: the link stops working at once. */
export async function DELETE(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    const { error } = await who.client.from("venue_pages").delete().eq("owner", who.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ removed: true });
  } catch (error) {
    return failed(request, "DELETE /api/venues", error);
  }
}
