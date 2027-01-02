import { NextResponse } from "next/server";
import { currentUser } from "@/lib/accounts/serverClient";
import { switchedOn, type Switch } from "@/lib/switches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The switches a browser may ask about. The others are only asked on the server. */
const ASKABLE: readonly Switch[] = ["seating", "own-artwork"];

/**
 * Whether a switched feature is on for the wedding the browser has open. The
 * wedding's id only picks its place in a rollout: it grants nothing.
 */
export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const asked = (await params).name;
  const known = ASKABLE.find((askable) => askable === asked);
  if (!known) return NextResponse.json({ error: "No such switch." }, { status: 404 });
  const wedding = new URL(request.url).searchParams.get("wedding");
  return NextResponse.json({ on: await switchedOn(known, await currentUser(), wedding) });
}
