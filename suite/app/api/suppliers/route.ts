import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { isOnWedding, requestedWedding } from "@/lib/accounts/requestedWedding";
import { check } from "@/lib/server/check";
import { allow, SHARE_LIMIT } from "@/lib/server/rateLimit";
import { publishSchema, shareEmailSchema, takeDownSchema } from "@/lib/suppliers/schemas";
import { supplierStore } from "@/lib/suppliers/supabaseStore";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
const unauthenticated = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });
const notYours = () => NextResponse.json({ error: "That is not a wedding you are on." }, { status: 404 });
const failed = (request: Request, where: string, error: unknown) => {
  requestLog(request).error({ err: error }, `[suppliers] ${where}`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

/** The wedding's suppliers' links, keys and confirmations included — for its members. */
export async function GET(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();
    const client = await serverClient();
    if (!client) return unconfigured();
    const weddingId = await requestedWedding(request, client, user.id);
    if (!weddingId) return notYours();
    return NextResponse.json({ links: await supplierStore(client).linksOf(weddingId) });
  } catch (error) {
    return failed(request, "GET /api/suppliers", error);
  }
}

/** Publish one supplier's sheet, or republish it under the same token and key. */
export async function PUT(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();
    if (!allow(`suppliers:publish:${user.id}`, SHARE_LIMIT)) {
      return NextResponse.json({ error: "Too many updates. Wait a while and try again." }, { status: 429 });
    }
    const input = check(publishSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const client = await serverClient();
    if (!client) return unconfigured();
    const { weddingId, ...publish } = input.value;
    if (!(await isOnWedding(client, user.id, weddingId))) return notYours();
    const published = await supplierStore(client).publish(weddingId, publish);
    if (!published) {
      return publish.token === undefined
        ? NextResponse.json({ error: "The link was published from elsewhere." }, { status: 409 })
        : NextResponse.json({ error: "That link has been taken down." }, { status: 410 });
    }
    return NextResponse.json(published);
  } catch (error) {
    return failed(request, "PUT /api/suppliers", error);
  }
}

/** Name the address this supplier signs in with, so their account finds the link; null stops it. */
export async function PATCH(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();
    const input = check(shareEmailSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const client = await serverClient();
    if (!client) return unconfigured();
    if (!(await isOnWedding(client, user.id, input.value.weddingId))) return notYours();
    await supplierStore(client).shareWith(input.value.weddingId, input.value.teamId, input.value.email);
    return NextResponse.json({});
  } catch (error) {
    return failed(request, "PATCH /api/suppliers", error);
  }
}

/** Take one supplier's link down: their copy stops working. */
export async function DELETE(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return unauthenticated();
    const input = check(takeDownSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const client = await serverClient();
    if (!client) return unconfigured();
    if (!(await isOnWedding(client, user.id, input.value.weddingId))) return notYours();
    await supplierStore(client).takeDown(input.value.weddingId, input.value.teamId);
    return NextResponse.json({});
  } catch (error) {
    return failed(request, "DELETE /api/suppliers", error);
  }
}
