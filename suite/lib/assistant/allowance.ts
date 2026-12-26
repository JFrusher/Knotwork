import { NextResponse } from "next/server";
import type { z } from "zod";
import { charisAvailable, env } from "@/lib/env";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { allow, spent, ASSISTANT_LIMIT, OWN_KEY_LIMIT, PHOTO_LIMIT, VISITOR_LIMIT, VISITORS_LIMIT } from "@/lib/server/rateLimit";
import type { Key } from "./provider";
import { ownKey, type ownKeySchema } from "./ownKey";
import { roomToday } from "./usage";

/**
 * Whose key a question goes out on, or the refusal to send back. Counts it against the day's allowance.
 * `admin` is set when it is the shared key, so the caller records what it cost.
 */
export async function allowanceFor(
  request: Request,
  theirs: z.infer<typeof ownKeySchema> | undefined,
  model: string,
  /** A page read from a picture, which has its own, smaller allowance on the shared key. */
  picture = false,
): Promise<{ key: Key; admin: ReturnType<typeof adminDocumentsClient> } | NextResponse> {
  // Signed out is allowed: anyone can try her on the example wedding, a few questions a day.
  const user = await currentUser();
  const caller = user ? user.id : `visitor:${visitor(request)}`;
  let key: Key;
  // Only counted against the shared allowance when it is the shared key.
  let admin: ReturnType<typeof adminDocumentsClient> = null;
  if (theirs) {
    // Else the server is a free relay to any public https address, for anyone.
    if (!user) return NextResponse.json({ error: "Sign in to use your own AI key.", signIn: true }, { status: 401 });
    if (!allow(`assistant:own:${caller}`, OWN_KEY_LIMIT)) {
      return NextResponse.json({ error: "That is a lot of questions in a minute. Wait a moment and ask again." }, { status: 429 });
    }
    const own = await ownKey(theirs);
    if (!own.ok) return NextResponse.json({ error: own.error }, { status: 400 });
    key = own.key;
  } else {
    if (!charisAvailable()) {
      return NextResponse.json({ error: "The assistant is not set up on this deployment." }, { status: 501 });
    }
    // This instance's own limits, looked at without counting, so a refusal costs nothing.
    const refused = () => {
      if (picture && spent(`photo:${caller}`, PHOTO_LIMIT)) {
        return NextResponse.json({ error: "That is today's five pages from pictures used up. Try again tomorrow." }, { status: 429 });
      }
      if (spent(`assistant:${caller}`, user ? ASSISTANT_LIMIT : VISITOR_LIMIT)) {
        return NextResponse.json(
          user
            ? { error: "That is today's questions used up. Try again tomorrow, or add your own AI key in Settings, under Charis." }
            : { error: "That is the demo's questions for today. Sign in for more.", signIn: true },
          { status: 429 },
        );
      }
      if (!user && spent("assistant:visitors", VISITORS_LIMIT)) {
        return NextResponse.json({ error: "Charis has had a busy day of demos. Sign in, or try again tomorrow.", signIn: true }, { status: 429 });
      }
      return null;
    };
    // Before the shared count is read: someone already out costs no database read.
    const early = refused();
    if (early) return early;
    // The provider's free allowance is per deployment, not per instance: the count in Postgres is the one that knows.
    admin = adminDocumentsClient();
    if (admin && !(await roomToday(admin, model))) {
      return NextResponse.json({ error: "Charis has answered all she can today. She is back after midnight UTC, or add your own AI key in Settings, under Charis." }, { status: 429 });
    }
    // Looked at again, as others may have counted during that wait. Nothing is waited for from here.
    const late = refused();
    if (late) return late;
    allow(`assistant:${caller}`, user ? ASSISTANT_LIMIT : VISITOR_LIMIT);
    if (!user) allow("assistant:visitors", VISITORS_LIMIT);
    if (picture) allow(`photo:${caller}`, PHOTO_LIMIT);
    key = { kind: "groq", key: env().GROQ_API_KEY! };
  }
  return { key, admin };
}

/** Who a signed-out caller is, as near as can be told. */
function visitor(request: Request): string {
  // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
