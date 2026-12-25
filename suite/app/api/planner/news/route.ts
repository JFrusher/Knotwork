import { NextResponse } from "next/server";
import { z } from "zod";
import { asAccount } from "@/lib/server/asAccount";
import { check } from "@/lib/server/check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const query = z.object({ account: z.string().min(1), since: z.iso.datetime() });

/** Guest replies, supplier confirmations and other people's changes since a time, counted by wedding. Row security decides whose. */
export const GET = (request: Request) =>
  asAccount(request, check(query, Object.fromEntries(new URL(request.url).searchParams)), async (client, { since, account }) => {
    const count = async (table: "rsvp_responses" | "supplier_links", at: "submitted_at" | "confirmed_at") => {
      // shortcut: one page of 1,000 rows, so a busier stretch than that reads low.
      const { data, error } = await client.from(table).select("wedding_id").gt(at, since);
      if (error) throw new Error(error.message);
      const counts: Record<string, number> = {};
      for (const { wedding_id } of data as Array<{ wedding_id: string }>) counts[wedding_id] = (counts[wedding_id] ?? 0) + 1;
      return counts;
    };
    const [replies, confirmations] = await Promise.all([count("rsvp_responses", "submitted_at"), count("supplier_links", "confirmed_at")]);
    const { data, error } = await client.from("wedding_documents").select("wedding_id").gt("updated_at", since).neq("updated_by", account);
    if (error) throw new Error(error.message);
    const changed = (data as Array<{ wedding_id: string }>).map((row) => row.wedding_id);
    return NextResponse.json({ replies, confirmations, changed }, { headers: { "cache-control": "no-store" } });
  });
