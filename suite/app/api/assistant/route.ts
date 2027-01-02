import { after, NextResponse } from "next/server";
import { z } from "zod";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { answer, weddingSchema } from "@/lib/assistant/harness";
import { BINDER_SKILL, SKILL_IDS } from "@/lib/assistant/skills";
import { MODELS } from "@/lib/assistant/provider";
import { ownKeySchema } from "@/lib/assistant/ownKey";
import { allowanceFor } from "@/lib/assistant/allowance";
import { recordUsage } from "@/lib/assistant/usage";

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
  /** The wedding has the new seating. It only widens what kinds of seating wish she may draft. */
  richer: z.boolean().optional(),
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

    const allowance = await allowanceFor(request, input.value.ownKey, MODELS.big);
    if (allowance instanceof NextResponse) return allowance;
    const { key, admin } = allowance;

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
        richer: input.value.richer,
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
