import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { allow, SITE_READ_LIMIT } from "@/lib/server/rateLimit";
import { tokenSchema } from "./schemas";
import type { SiteStore } from "./store";
import { siteStore } from "./supabaseStore";

const unconfigured = () => NextResponse.json({ error: "Wedding websites are not set up on this deployment." }, { status: 501 });
const gone = () => NextResponse.json({ error: "This link is not live." }, { status: 404 });

/** A guest's read of a website: sealed, by token alone, and nothing that says whose wedding it is. */
export async function guestRead(request: Request, params: Promise<{ token: string }>, where: string, read: (store: SiteStore, token: string) => Promise<object | null>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    // Before the token is looked at, so guessing tokens is as slow as asking.
    if (!allow(`site:read:${caller}`, SITE_READ_LIMIT)) {
      return NextResponse.json({ error: "Too many tries. Wait a little and try again." }, { status: 429 });
    }
    const token = check(tokenSchema, (await params).token);
    if (!token.ok) return gone();
    const client = await serverClient();
    if (!client) return unconfigured();
    const sealed = await read(siteStore(client), token.value);
    return sealed ? NextResponse.json(sealed, { headers: { "cache-control": "no-store" } }) : gone();
  } catch (error) {
    requestLog(request).error({ err: error }, `[site] GET ${where}`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
