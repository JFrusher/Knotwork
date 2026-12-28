import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, LIBRARY_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { supplierCardSchema } from "@/lib/suppliers/card";
import { lastThirtyDays } from "@/lib/partners/counts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const failed = (request: Request, where: string, error: unknown) => {
  requestLog(request).error({ err: error }, `[supplier card] ${where}`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

async function owner() {
  if (!accountsConfigured()) return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
  const user = await currentUser();
  const client = await serverClient();
  if (!user || !client) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return { id: user.id, client };
}

/** This account's supplier card, or null. */
export async function GET(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    const { data, error } = await who.client.from("supplier_cards").select("token, content").eq("owner", who.id).maybeSingle();
    if (error) throw new Error(error.message);
    return NextResponse.json({ card: data, counts: await lastThirtyDays(who.client, who.id, "card") });
  } catch (error) {
    return failed(request, "GET /api/suppliers/card", error);
  }
}

/** Publish the card, or replace what its link shows. */
export async function PUT(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    if (!allow(`cards:publish:${who.id}`, LIBRARY_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const content = check(supplierCardSchema, await request.json().catch(() => null));
    if (!content.ok) return NextResponse.json({ error: content.error }, { status: 400 });
    // Not an upsert: that would need the right to write `owner` on a row already there.
    const row = { content: content.value, updated_at: new Date().toISOString() };
    const updated = await who.client.from("supplier_cards").update(row).eq("owner", who.id).select("token");
    if (updated.error) throw new Error(updated.error.message);
    let saved = updated.data[0];
    if (!saved) {
      const inserted = await who.client.from("supplier_cards").insert({ owner: who.id, ...row }).select("token").single();
      if (inserted.error) throw new Error(inserted.error.message);
      saved = inserted.data;
    }
    // As at sign-in: a supplier with no wedding is not handed one later, even after taking the card down.
    // After either write, so publishing again repairs a mark that failed.
    const wedding = await who.client.from("wedding_members").select("wedding_id").eq("user_id", who.id).limit(1);
    if (wedding.error) throw new Error(wedding.error.message);
    if (wedding.data.length === 0) {
      const marked = await who.client.auth.updateUser({ data: { supplier: true } });
      if (marked.error) throw marked.error;
    }
    return NextResponse.json(saved);
  } catch (error) {
    return failed(request, "PUT /api/suppliers/card", error);
  }
}

/** Take the card down: the link stops working at once. */
export async function DELETE(request: Request) {
  try {
    const who = await owner();
    if (who instanceof NextResponse) return who;
    // Only the card the supplier was looking at: another tab may have published a new one since.
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const { data, error } = await who.client.from("supplier_cards").delete().eq("owner", who.id).eq("token", token).select("token");
    if (error) throw new Error(error.message);
    if (data.length === 0) return NextResponse.json({ error: "This card changed somewhere else. Reload the page." }, { status: 409 });
    return NextResponse.json({ removed: true });
  } catch (error) {
    return failed(request, "DELETE /api/suppliers/card", error);
  }
}
