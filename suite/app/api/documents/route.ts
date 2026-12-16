import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { verifiedUser, serverClient } from "@/lib/accounts/serverClient";
import { requestedWedding } from "@/lib/accounts/requestedWedding";
import { documentStore } from "@/lib/documents/supabaseStore";
import { getDocumentHandler, saveDocumentHandler } from "@/lib/documents/handlers";
import { NotOnWedding } from "@/lib/documents/store";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () =>
  NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });

const unauthenticated = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });

const noWedding = () =>
  NextResponse.json({ error: "That is not a wedding you are on." }, { status: 404 });

const throttled = () =>
  NextResponse.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });

const failed = (request: Request, where: string, error: unknown) => {
  requestLog(request).error({ err: error }, `[documents] ${where}`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

export async function GET(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await verifiedUser();
    if (!user) return unauthenticated();

    const client = await serverClient();
    if (!client) return unconfigured();

    const weddingId = await requestedWedding(request, client, user.id);
    if (!weddingId) return noWedding();

    const known = Number(new URL(request.url).searchParams.get("known"));
    const reply = await getDocumentHandler(documentStore(client), weddingId, Number.isInteger(known) && known > 0 ? known : undefined);
    return NextResponse.json(reply.body, { status: reply.status });
  } catch (error) {
    return failed(request, "GET /api/documents", error);
  }
}

interface PutBody {
  document: unknown;
  expectedVersion: number;
}

export async function PUT(request: Request) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await verifiedUser();
    if (!user) return unauthenticated();

    // Keyed by account, not by IP: two couples on one office or mobile-carrier
    // NAT must not share a budget. The trade is that an *unauthenticated*
    // flood is not throttled here at all — those requests are refused by
    // `verifiedUser()` above before any document work happens, which is cheap
    // but not free. Accepted deliberately; revisit if it ever shows up in
    // real traffic.
    if (!allow(`documents:write:${user.id}`, WRITE_LIMIT)) return throttled();

    const client = await serverClient();
    if (!client) return unconfigured();

    // No membership read first: the save RPC checks it, and refuses with NotOnWedding.
    const weddingId = new URL(request.url).searchParams.get("wedding");
    if (!weddingId) return noWedding();

    // `null` is valid JSON too, so a parse that succeeds can still be no body at all.
    const body = (await request.json().catch(() => null)) as PutBody | null;
    if (!body || typeof body.expectedVersion !== "number" || body.document === undefined) {
      return NextResponse.json({ error: "A document and its expected version are required." }, { status: 400 });
    }

    const reply = await saveDocumentHandler(documentStore(client), weddingId, body.document, body.expectedVersion);
    return NextResponse.json(reply.body, { status: reply.status });
  } catch (error) {
    if (error instanceof NotOnWedding) return noWedding();
    return failed(request, "PUT /api/documents", error);
  }
}
