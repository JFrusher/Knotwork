import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { requestLog } from "@/lib/server/log";
import { notify } from "@/lib/server/ntfy";

/**
 * Each morning, tells the owner's phone how many accounts and weddings are new.
 * A quiet day sends nothing. Same credential rule as the retention sweep.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE = 1000;

export async function GET(request: Request) {
  const { CRON_SECRET, NTFY_TOPIC } = env();
  if (!CRON_SECRET || !NTFY_TOPIC) return NextResponse.json({ error: "No summary is configured." }, { status: 501 });

  const presented = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ error: "No." }, { status: 401 });
  }

  const admin = adminDocumentsClient();
  if (!admin) return NextResponse.json({ error: "No backend." }, { status: 501 });

  try {
    // shortcut: Vercel may start this up to an hour late, so one sign-up near the edge can be counted twice or not at all.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const users = await admin.auth.admin.listUsers({ page: 1, perPage: PAGE });
    if (users.error) throw new Error(users.error.message);
    // shortcut: one page of accounts; read them all once there are this many.
    if (users.data.users.length === PAGE) throw new Error("Too many accounts to count in one page.");
    const accounts = users.data.users.filter((user) => new Date(user.created_at) >= since).length;

    const weddings = await admin.from("account_weddings").select("id", { count: "exact", head: true }).gte("created_at", since.toISOString());
    if (weddings.error) throw new Error(weddings.error.message);

    const summary = { accounts, weddings: weddings.count ?? 0 };
    if (summary.accounts || summary.weddings) {
      await notify({ title: "Since yesterday", message: `New accounts: ${summary.accounts}. New weddings: ${summary.weddings}.` });
    }
    return NextResponse.json(summary);
  } catch (err) {
    requestLog(request).error({ err }, "[Knotwork] morning summary failed");
    return NextResponse.json({ error: "The summary failed." }, { status: 503 });
  }
}
