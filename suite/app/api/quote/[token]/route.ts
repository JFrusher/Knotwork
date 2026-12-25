import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { billSchema } from "@/lib/planner/bills";
import { check } from "@/lib/server/check";
import { allow, CONFIRM_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const token = z.string().regex(/^[0-9a-f]{32}$/);
const unconfigured = () => NextResponse.json({ error: "Quote links are not set up on this deployment." }, { status: 501 });
const gone = () => NextResponse.json({ error: "This link is not live." }, { status: 404 });
const failed = (request: Request, error: unknown) => {
  requestLog(request).error({ err: error }, `[quote] ${request.method} /api/quote/[token]`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

/** What a client's link shows. Anyone holding the link may read it. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const held = token.safeParse((await params).token);
    if (!held.success) return gone();
    const client = await serverClient();
    if (!client) return unconfigured();
    const { data, error } = await client.rpc("read_quote", { p_token: held.data });
    if (error) throw new Error(error.message);
    const row = (data as Array<{ content: unknown; version: number; brand: unknown; accepted_name: string | null; accepted_at: string | null }>)[0];
    if (!row) return gone();
    return NextResponse.json(
      { content: billSchema.parse(row.content), version: row.version, brand: row.brand, acceptedName: row.accepted_name, acceptedAt: row.accepted_at },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return failed(request, error);
  }
}

/** The client types their name and accepts what is on their screen. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const held = token.safeParse((await params).token);
    if (!held.success) return gone();
    const input = check(z.object({ name: z.string().trim().min(1).max(100), version: z.number().int() }), await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    if (!allow(`quote:${held.data}`, CONFIRM_LIMIT)) return NextResponse.json({ error: "Too many tries. Wait a while and try again." }, { status: 429 });
    const client = await serverClient();
    if (!client) return unconfigured();
    const { data, error } = await client.rpc("accept_quote", { p_token: held.data, p_name: input.value.name, p_version: input.value.version });
    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "This quote has changed, run out or been accepted. Reload the page." }, { status: 409 });
    return NextResponse.json({});
  } catch (error) {
    return failed(request, error);
  }
}
