import { NextResponse } from "next/server";
import { serverClient } from "@/lib/accounts/serverClient";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { firstSignInHandler } from "@/lib/accounts/handlers";
import { requestLog } from "@/lib/server/log";
import { sameOriginPath } from "@/lib/accounts/sameOriginPath";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Where every sign-in lands — an emailed code or link, Google, a passkey, and
 * invites alike.
 *
 * Supabase's redirect carries a PKCE `code`, not a session: it has to be exchanged
 * here, server-side, so the session cookies are set on the response before any
 * page renders. `next` is where to go once that's done (the invite page, for
 * an invite), so pages downstream can assume a session already exists.
 */
/**
 * Whether signing in should start a wedding for someone who has none.
 *
 * Yes, except on the way to an invite — someone arriving to join their
 * partner's wedding who was handed one of their own first could never join,
 * a partner being on one wedding at a time — and except for a planner
 * arriving at their weddings, who has clients rather than a wedding of their
 * own, a venue arriving from the venues page, which has a page instead, and a
 * supplier arriving to make their card or at their bookings, or anyone on the business side.
 */
export function startsAWedding(destination: string): boolean {
  return !destination.startsWith("/invite/") && !destination.startsWith("/weddings") && !destination.startsWith("/your-venue") && destination !== "/supplier/card" && destination !== "/booked" && !destination.startsWith("/business");
}

async function hasWedding(client: NonNullable<Awaited<ReturnType<typeof serverClient>>>, userId: string): Promise<boolean> {
  const { data, error } = await client.from("wedding_members").select("wedding_id").eq("user_id", userId).limit(1);
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** A venue, planner or supplier signing in by any other way is still not a couple. */
async function hasBusiness(client: NonNullable<Awaited<ReturnType<typeof serverClient>>>, userId: string): Promise<boolean> {
  for (const table of ["venue_pages", "supplier_cards", "planner_clients", "planner_pages", "kept_supplier_links"]) {
    const { data, error } = await client.from(table).select("owner").eq("owner", userId).limit(1);
    if (error) throw new Error(error.message);
    if (data.length > 0) return true;
  }
  // Also a supplier a couple shared with by email, who has no row of their own yet.
  const bookings = await client.rpc("read_kept_supplier_links");
  if (bookings.error) throw new Error(bookings.error.message);
  return (bookings.data as unknown[]).length > 0;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  // A provider that refused or was cancelled (Google) returns here with
  // `error` and no code — a failed sign-in, not an absent one.
  const providerError = url.searchParams.get("error");

  const destination = sameOriginPath(next, url.origin);
  // A `token_hash` link works in any browser, so anyone could be sent one of their own to sign a victim into the sender's account. Only a PKCE `code` is exchanged: it needs the cookie of the browser that asked.
  let failed = Boolean(providerError) || url.searchParams.has("token_hash");
  let client: Awaited<ReturnType<typeof serverClient>> = null;
  let userId: string | null = null;
  // Already marked as a venue or a supplier.
  let business = false;
  let started = false;

  try {
    client = await serverClient();
    if (!client) {
      failed ||= Boolean(code);
    } else if (code) {
      // PKCE. The verifier lives in a cookie set when the link was requested,
      // so this only succeeds in the browser that asked for it.
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      failed = Boolean(error);
      userId = data.user?.id ?? null;
      business = data.user?.user_metadata?.venue === true || data.user?.user_metadata?.supplier === true;
    } else if (!providerError) {
      // Already signed in, in the browser: the emailed six-digit code is
      // checked there, and the login page comes here afterwards so a first
      // sign-in starts its wedding the same way every other one does.
      const { data } = await client.auth.getUser();
      userId = data.user?.id ?? null;
      business = data.user?.user_metadata?.venue === true || data.user?.user_metadata?.supplier === true;
    }

  } catch (error) {
    requestLog(request).error({ err: error }, "[accounts] GET /auth/callback");
    failed = true;
  }

  // Remembered on the account, so a venue or supplier with nothing published yet is still not handed a wedding.
  // Only from their own way in, and never an account that already has a wedding: a couple can open these pages too.
  const mark = destination === "/your-venue?from=venues" ? "venue" : destination === "/supplier/card" ? "supplier" : null;
  // With no code this acts on the session already there, so a link on another site must not be able to mark it.
  const ownWayIn = Boolean(code) || request.headers.get("sec-fetch-site") !== "cross-site";
  if (client && userId && !failed && mark && ownWayIn) {
    try {
      if (!(await hasWedding(client, userId))) {
        if (!business) {
          const { error } = await client.auth.updateUser({ data: { [mark]: true } });
          if (error) throw error;
        }
        // Asked every time, so a claim that failed is made on the next visit.
        const claim = await client.rpc("claim_business_kind", { p_kind: mark });
        if (claim.error) throw new Error(claim.error.message);
      }
    } catch (error) {
      requestLog(request).error({ err: error }, `[accounts] GET /auth/callback: marking a ${mark}`);
    }
  }

  if (client && userId && !failed && !business && startsAWedding(destination)) {
    // Apart from the sign-in: a wedding that could not be started is not a
    // link that did not work, and must not be reported as one. The account
    // page offers to start it by hand.
    try {
      if (!(await hasBusiness(client, userId))) {
        const reply = await firstSignInHandler(accountsStore(client), userId);
        started = Boolean((reply.body as { weddingId?: string | null }).weddingId);
      }
    } catch (error) {
      requestLog(request).error({ err: error }, "[accounts] GET /auth/callback: starting a wedding");
    }
  }

  // A silent failure here is the worst outcome: the user clicked a link, was
  // returned to a page saying "sign in", and had no way to know the link had
  // been opened somewhere it could not work.
  if (failed || !userId) {
    const target = new URL(destination, url.origin);
    if (failed) target.searchParams.set("signin", "failed");
    return NextResponse.redirect(target);
  }
  // Signed in: one stop on the way, which asks a new couple their names and
  // date, and offers a passkey to anyone without one, then goes on to `next`.
  const welcome = new URL("/welcome", url.origin);
  welcome.searchParams.set("next", destination);
  if (started) welcome.searchParams.set("new", "1");
  return NextResponse.redirect(welcome);
}
