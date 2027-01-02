import { NextResponse } from "next/server";
import { currentUser } from "@/lib/accounts/serverClient";
import { switchedOn } from "@/lib/switches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Whether the new seating is on for the wedding the browser has open. The
 * wedding's id only picks its place in a rollout: it grants nothing.
 */
export async function GET(request: Request) {
  const wedding = new URL(request.url).searchParams.get("wedding");
  return NextResponse.json({ on: await switchedOn("seating", await currentUser(), wedding) });
}
