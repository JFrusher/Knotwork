import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured, assistantConfigured, env } from "@/lib/env";
import { currentUser } from "@/lib/accounts/serverClient";
import { check } from "@/lib/server/check";
import { allow, ASSISTANT_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { systemPrompt } from "@/lib/assistant/prompt";
import { complete, ProviderError } from "@/lib/assistant/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const askSchema = z.object({
  /** `assistantContext().wedding`, already pseudonymised in the browser. */
  wedding: z.record(z.string(), z.unknown()),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(40),
});

/**
 * One turn of the assistant. Relays to the model and keeps nothing: the
 * wedding arrives with the question and is gone with the answer.
 */
export async function POST(request: Request) {
  try {
    if (!assistantConfigured() || !accountsConfigured()) {
      return NextResponse.json({ error: "The assistant is not set up on this deployment." }, { status: 501 });
    }
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (!allow(`assistant:${user.id}`, ASSISTANT_LIMIT)) {
      return NextResponse.json({ error: "That is today's questions used up. Try again tomorrow." }, { status: 429 });
    }

    const input = check(askSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

    const wedding = JSON.stringify(input.value.wedding);
    const found = contactDetails([wedding, ...input.value.messages.map((m) => m.content)].join("\n"));
    if (found) {
      return NextResponse.json(
        { error: `That includes ${found}, which the assistant never sends. Take it out and ask again.` },
        { status: 400 },
      );
    }

    const reply = await complete(env().GROQ_API_KEY!, [
      { role: "system", content: systemPrompt(wedding) },
      ...input.value.messages,
    ]);
    return NextResponse.json({ reply });
  } catch (error) {
    if (error instanceof ProviderError && error.resting) {
      return NextResponse.json({ error: "The assistant is resting. Try again in a few minutes." }, { status: 503 });
    }
    requestLog(request).error({ err: error }, "[assistant] POST /api/assistant");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
