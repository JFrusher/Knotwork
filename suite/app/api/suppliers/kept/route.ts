import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, SHARE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { publishSchema, tokenSchema } from "@/lib/suppliers/schemas";
import type { KeptSheet } from "@/lib/suppliers/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const keepSchema = z.strictObject({ token: tokenSchema, key: publishSchema.shape.key });
const dropSchema = z.strictObject({ token: tokenSchema });

const failed = (request: Request, where: string, error: unknown) => {
  requestLog(request).error({ err: error }, `[suppliers] ${where}`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

async function business() {
  if (!accountsConfigured()) return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
  const user = await currentUser();
  const client = await serverClient();
  if (!user || !client) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return { id: user.id, client };
}

/** The links this account has kept. */
export async function GET(request: Request) {
  try {
    const who = await business();
    if (who instanceof NextResponse) return who;
    const { data, error } = await who.client.rpc("read_kept_supplier_links");
    if (error) throw new Error(error.message);
    const links: KeptSheet[] = (data as Record<string, string | null>[]).map((row) => ({
      token: row.token!,
      key: row.share_key!,
      ciphertext: row.ciphertext!,
      iv: row.iv!,
      publishedAt: row.published_at!,
      confirmedAt: row.confirmed_at ?? null,
    }));
    return NextResponse.json({ links }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return failed(request, "GET /api/suppliers/kept", error);
  }
}

/** Keep a link in this account. Its key is wanted too: the token alone opens nothing. */
export async function PUT(request: Request) {
  try {
    const who = await business();
    if (who instanceof NextResponse) return who;
    if (!allow(`suppliers:keep:${who.id}`, SHARE_LIMIT)) {
      return NextResponse.json({ error: "Too many at once. Wait a while and try again." }, { status: 429 });
    }
    const input = check(keepSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { data, error } = await who.client.rpc("keep_supplier_link", { p_token: input.value.token, p_key: input.value.key });
    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "This link is not live." }, { status: 404 });
    return NextResponse.json({});
  } catch (error) {
    return failed(request, "PUT /api/suppliers/kept", error);
  }
}

/** Take one off this account's list. The link itself stays. */
export async function DELETE(request: Request) {
  try {
    const who = await business();
    if (who instanceof NextResponse) return who;
    const input = check(dropSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { error } = await who.client.from("kept_supplier_links").delete().eq("owner", who.id).eq("token", input.value.token);
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  } catch (error) {
    return failed(request, "DELETE /api/suppliers/kept", error);
  }
}
