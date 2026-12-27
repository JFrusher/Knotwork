import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { accountsConfigured } from "@/lib/env";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { allow, SITE_READ_LIMIT } from "@/lib/server/rateLimit";
import { tokenSchema } from "@/lib/suppliers/schemas";
import type { PartnerPage } from "./counts";

const bodySchema = z.strictObject({ used: z.boolean() });

/** Count that a venue page or supplier card was opened or used. Nothing about who is kept. */
export async function recordCount(request: Request, page: PartnerPage, token: string): Promise<NextResponse> {
  try {
    const client = accountsConfigured() ? adminDocumentsClient() : null;
    if (!client) return NextResponse.json({ error: "Counting is not set up on this deployment." }, { status: 501 });
    const found = check(tokenSchema, token);
    if (!found.ok) return NextResponse.json({ error: "This link is not live." }, { status: 404 });
    const body = check(bodySchema, await request.json().catch(() => null));
    if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 });
    // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`counts:${caller}`, SITE_READ_LIMIT)) return NextResponse.json({ error: "Too many openings. Wait a while and try again." }, { status: 429 });
    // Read only to leave out the owner looking at their own page.
    const viewer = (await currentUser())?.id ?? null;
    const { error } = await client.rpc("count_partner", { p_page: page, p_token: found.value, p_used: body.value.used, p_viewer: viewer });
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  } catch (error) {
    requestLog(request).error({ err: error }, `[partner counts] ${page}`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
