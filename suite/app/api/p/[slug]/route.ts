import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { serverClient } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { enquirySchema, slugSchema } from "@/lib/planner/page";
import { check } from "@/lib/server/check";
import { allow, CONFIRM_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unconfigured = () => NextResponse.json({ error: "Planner pages are not set up on this deployment." }, { status: 501 });
const gone = () => NextResponse.json({ error: "There is no page here." }, { status: 404 });
const failed = (request: Request, error: unknown) => {
  requestLog(request).error({ err: error }, `[planner page] ${request.method} /api/p/[slug]`);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
};

/** A published planner page. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const slug = slugSchema.safeParse((await params).slug);
    if (!slug.success) return gone();
    const client = await serverClient();
    if (!client) return unconfigured();
    const { data, error } = await client.rpc("read_planner_page", { p_slug: slug.data });
    if (error) throw new Error(error.message);
    return data ? NextResponse.json(data) : gone();
  } catch (error) {
    return failed(request, error);
  }
}

/** A couple's enquiry. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const slug = slugSchema.safeParse((await params).slug);
    if (!slug.success) return gone();
    const input = check(enquirySchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`enquiry:${slug.data}:${caller}`, CONFIRM_LIMIT)) return NextResponse.json({ error: "Too many enquiries just now. Try again in an hour." }, { status: 429 });
    const client = adminDocumentsClient();
    if (!client) return unconfigured();
    const { names, date, venue, contact, message } = input.value;
    const { data, error } = await client.rpc("send_enquiry", { p_slug: slug.data, p_names: names, p_date: date, p_venue: venue, p_contact: contact, p_message: message });
    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "This page cannot take enquiries just now." }, { status: 409 });
    return NextResponse.json({});
  } catch (error) {
    return failed(request, error);
  }
}
