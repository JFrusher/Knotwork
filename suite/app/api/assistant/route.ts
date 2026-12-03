import { NextResponse } from "next/server";
import { z } from "zod";
import { charisAvailable, env } from "@/lib/env";
import { currentUser } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, ASSISTANT_LIMIT, VISITOR_LIMIT, VISITORS_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { systemPrompt } from "@/lib/assistant/prompt";
import { ProviderError, stream } from "@/lib/assistant/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const askSchema = z.object({
  /** `assistantContext().wedding`, already pseudonymised in the browser. */
  wedding: z.record(z.string(), z.unknown()),
  /** The page the person is looking at, so "this table" has a meaning. */
  page: z.string().max(100),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(40),
});

/**
 * One turn of the assistant. Relays to the model and keeps nothing: the
 * wedding arrives with the question and is gone with the answer, which is
 * streamed back as plain text.
 */
export async function POST(request: Request) {
  try {
    if (!charisAvailable()) {
      return NextResponse.json({ error: "The assistant is not set up on this deployment." }, { status: 501 });
    }
    // Signed out is allowed: anyone can try her on the example wedding, a few questions a day.
    const user = await currentUser();
    if (user ? !allow(`assistant:${user.id}`, ASSISTANT_LIMIT) : !allow(`assistant:visitor:${visitor(request)}`, VISITOR_LIMIT)) {
      return NextResponse.json(
        user
          ? { error: "That is today's questions used up. Try again tomorrow." }
          : { error: "That is the demo's questions for today. Sign in for more.", signIn: true },
        { status: 429 },
      );
    }
    if (!user && !allow("assistant:visitors", VISITORS_LIMIT)) {
      return NextResponse.json({ error: "Charis has had a busy day of demos. Sign in, or try again tomorrow.", signIn: true }, { status: 429 });
    }

    const input = check(askSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

    const wedding = JSON.stringify(input.value.wedding);
    const found = contactDetails([wedding, input.value.page, ...input.value.messages.map((m) => m.content)].join("\n"));
    if (found) {
      return NextResponse.json(
        { error: `That includes ${found}, which the assistant never sends. Take it out and ask again.` },
        { status: 400 },
      );
    }

    const reply = await stream(env().GROQ_API_KEY!, [
      { role: "system", content: systemPrompt(wedding, input.value.page) },
      ...input.value.messages,
    ]);
    return new Response(reply.pipeThrough(new TextEncoderStream()), {
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ProviderError && error.resting) {
      return NextResponse.json({ error: "The assistant is resting. Try again in a few minutes." }, { status: 503 });
    }
    requestLog(request).error({ err: error }, "[assistant] POST /api/assistant");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Who a signed-out caller is, as near as can be told. */
function visitor(request: Request): string {
  // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
