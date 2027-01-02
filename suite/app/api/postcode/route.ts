import { NextResponse } from "next/server";
import { z } from "zod";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { allow, POSTCODE_LIMIT } from "@/lib/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_A_POSTCODE = "That does not look like a UK postcode.";
/** Loose on purpose: postcodes.io decides what exists. Tight enough that an address or a name is never sent on. */
const asked = z.object({ postcode: z.string(NOT_A_POSTCODE).trim().regex(/^[a-z]{1,2}\d[a-z\d]? ?\d[a-z]{2}$/i, NOT_A_POSTCODE) });
/** Null for the few postcodes with no position, such as the Channel Islands'. */
const found = z.object({ result: z.tuple([z.object({ result: z.object({ latitude: z.number().nullable(), longitude: z.number().nullable() }).nullable() })]) });
const FAILED = "The postcode lookup is not working just now. Try again, or type the latitude and longitude.";
const fourPlaces = (degrees: number) => Math.round(degrees * 10_000) / 10_000;
const say = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * A venue's postcode to its position, by way of postcodes.io. A POST both ways,
 * so the postcode is in no address that a log or an error report keeps (Sentry
 * records the addresses this server fetches). postcodes.io's bulk lookup is its POST.
 */
export async function POST(request: Request) {
  try {
    // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
    const caller = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`postcode:${caller}`, POSTCODE_LIMIT)) return say("That is a lot of lookups. Please try again later.", 429);
    const input = check(asked, await request.json().catch(() => null));
    if (!input.ok) return say(input.error, 400);
    const response = await fetch("https://api.postcodes.io/postcodes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ postcodes: [input.value.postcode] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`postcodes.io: ${response.status}`);
    const [{ result }] = found.parse(await response.json()).result;
    if (result === null) return say("Postcode not found.", 404);
    const { latitude, longitude } = result;
    if (latitude === null || longitude === null) return say("No position is known for that postcode. Type the latitude and longitude instead.", 404);
    return NextResponse.json({ latitude: fourPlaces(latitude), longitude: fourPlaces(longitude) });
  } catch (error) {
    requestLog(request).error({ err: error }, "[postcode] POST /api/postcode");
    return say(FAILED, 502);
  }
}
