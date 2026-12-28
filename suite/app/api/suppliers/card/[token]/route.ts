import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, SITE_READ_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { tokenSchema } from "@/lib/suppliers/schemas";
import { recordCount } from "@/lib/partners/record";
import { supplierCardSchema } from "@/lib/suppliers/card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gone = () => NextResponse.json({ error: "This link is not live." }, { status: 404 });

// shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
const callerOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** What a supplier's card link shows. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return NextResponse.json({ error: "Supplier cards are not set up on this deployment." }, { status: 501 });
    const token = check(tokenSchema, (await params).token);
    if (!token.ok) return gone();
    if (!allow(`cards:read:${callerOf(request)}`, SITE_READ_LIMIT)) {
      return NextResponse.json({ error: "Too many openings. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) throw new Error("No database client.");
    const { data, error } = await client.rpc("read_supplier_card", { p_token: token.value });
    if (error) throw new Error(error.message);
    // Checked again on the way out: an owner can write their row without going through this app.
    const card = supplierCardSchema.safeParse(data);
    return card.success ? NextResponse.json({ card: card.data }, { headers: { "cache-control": "no-store" } }) : gone();
  } catch (error) {
    requestLog(request).error({ err: error }, "[supplier card] GET /api/suppliers/card/[token]");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return recordCount(request, "card", (await params).token);
}
