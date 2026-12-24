import { after, NextResponse } from "next/server";
import { z } from "zod";
import { charisAvailable, env } from "@/lib/env";
import { currentUser } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, ASSISTANT_LIMIT, OWN_KEY_LIMIT, VISITOR_LIMIT, VISITORS_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { answer, weddingSchema } from "@/lib/assistant/harness";
import { BINDER_SKILL, SKILL_IDS } from "@/lib/assistant/skills";
import { MODELS, type Key } from "@/lib/assistant/provider";
import { ownKey, ownKeySchema } from "@/lib/assistant/ownKey";
import { recordUsage, roomToday } from "@/lib/assistant/usage";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The example wedding, 116 guests, is 16,000 characters; this allows about twelve times that. */
const MAX_WEDDING_CHARS = 200_000;

const OUT_OF_DATE = "Knotwork has been updated since this page loaded. Reload it, and Charis will answer.";

const askSchema = z.object({
  /** `assistantContext().wedding`, already pseudonymised in the browser. */
  wedding: weddingSchema,
  /** The page the person is looking at, so "this table" has a meaning. */
  page: z.string().max(100),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(40)
    .refine((messages) => messages.at(-1)!.role === "user", "The last message must be the question."),
  /** The planner or their assistant is asking: it changes how she speaks, and nothing she may read. */
  planner: z.boolean().optional(),
  /** The skill the couple chose in the composer; otherwise the harness picks one. */
  skill: z.enum([...SKILL_IDS, BINDER_SKILL]).optional(),
  /** The person's own AI key, from their browser. Used for this question only, never logged or kept. */
  ownKey: ownKeySchema.optional(),
});

/**
 * One turn of the assistant. Runs the harness and keeps nothing: the wedding
 * arrives with the question and is gone with the answer, which is streamed back
 * as it happens, one JSON event a line.
 */
export async function POST(request: Request) {
  try {
    const input = check(askSchema, await request.json().catch(() => null));
    // The page builds the wedding it sends, so one this version cannot read is a page from before an update, not a mistake to explain.
    if (!input.ok) {
      const stale = input.error.startsWith("wedding.");
      // Schema path and rule only, no value: a page that is current but wrong must not look like a stale one.
      if (stale) requestLog(request).warn({ issue: input.error }, "[assistant] wedding rejected");
      return NextResponse.json({ error: stale ? OUT_OF_DATE : input.error }, { status: 400 });
    }
    // The schema bounds the chat but not the wedding, and every character of it is paid for in tokens, on the shared allowance.
    const wedding = JSON.stringify(input.value.wedding);
    if (wedding.length > MAX_WEDDING_CHARS) return NextResponse.json({ error: "That wedding is too big to send to the assistant." }, { status: 413 });

    // Before any allowance is counted: a refused question sends nothing, so it must not cost a day's question.
    const found = contactDetails([wedding, input.value.page, ...input.value.messages.map((m) => m.content)].join("\n"));
    if (found) {
      return NextResponse.json(
        { error: `That includes ${found}, which the assistant never sends. Take it out and ask again.` },
        { status: 400 },
      );
    }

    // Signed out is allowed: anyone can try her on the example wedding, a few questions a day.
    const user = await currentUser();
    const caller = user ? user.id : `visitor:${visitor(request)}`;
    let key: Key;
    // Only counted against the shared allowance when it is the shared key.
    let admin: ReturnType<typeof adminDocumentsClient> = null;
    if (input.value.ownKey) {
      // Else the server is a free relay to any public https address, for anyone.
      if (!user) return NextResponse.json({ error: "Sign in to use your own AI key.", signIn: true }, { status: 401 });
      if (!allow(`assistant:own:${caller}`, OWN_KEY_LIMIT)) {
        return NextResponse.json({ error: "That is a lot of questions in a minute. Wait a moment and ask again." }, { status: 429 });
      }
      const own = await ownKey(input.value.ownKey);
      if (!own.ok) return NextResponse.json({ error: own.error }, { status: 400 });
      key = own.key;
    } else {
      if (!charisAvailable()) {
        return NextResponse.json({ error: "The assistant is not set up on this deployment." }, { status: 501 });
      }
      if (!allow(`assistant:${caller}`, user ? ASSISTANT_LIMIT : VISITOR_LIMIT)) {
        return NextResponse.json(
          user
            ? { error: "That is today's questions used up. Try again tomorrow, or add your own AI key in Settings, under Charis." }
            : { error: "That is the demo's questions for today. Sign in for more.", signIn: true },
          { status: 429 },
        );
      }
      if (!user && !allow("assistant:visitors", VISITORS_LIMIT)) {
        return NextResponse.json({ error: "Charis has had a busy day of demos. Sign in, or try again tomorrow.", signIn: true }, { status: 429 });
      }
      // The provider's free allowance is per deployment, not per instance: the count in Postgres is the one that knows.
      admin = adminDocumentsClient();
      if (admin && !(await roomToday(admin, MODELS.big))) {
        return NextResponse.json({ error: "Charis has answered all she can today. She is back after midnight UTC, or add your own AI key in Settings, under Charis." }, { status: 429 });
      }
      key = { kind: "groq", key: env().GROQ_API_KEY! };
    }

    // The server can be frozen as soon as the answer is sent, so `after` holds it until every count is written.
    const counts: Promise<void>[] = [];
    if (admin) after(() => Promise.all(counts));

    const events = answer(
      {
        key,
        wedding: input.value.wedding,
        page: input.value.page,
        messages: input.value.messages,
        skill: input.value.skill,
        planner: input.value.planner,
        // What each call cost: in the logs, and added to the day's count in Postgres.
        meter: (call, usage) => {
          requestLog(request).info({ call, ...usage }, "[assistant] usage");
          if (admin) counts.push(recordUsage(admin, call, usage).catch((error) => requestLog(request).error({ err: error }, "[assistant] usage count")));
        },
      },
      (error) => requestLog(request).error({ err: error }, "[assistant] harness"),
    );
    return new Response(events.pipeThrough(new TextEncoderStream()), {
      headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
    });
  } catch (error) {
    requestLog(request).error({ err: error }, "[assistant] POST /api/assistant");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Who a signed-out caller is, as near as can be told. */
function visitor(request: Request): string {
  // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
