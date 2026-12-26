import { after, NextResponse } from "next/server";
import { z } from "zod";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { complete, MODELS, ProviderError } from "@/lib/assistant/provider";
import { ownKeySchema } from "@/lib/assistant/ownKey";
import { allowanceFor } from "@/lib/assistant/allowance";
import { recordUsage } from "@/lib/assistant/usage";
import { MAX_QUOTE_CHARS, READ_SCHEMA, readMessages, readSchema } from "@/lib/money/readQuote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const askSchema = z.object({
  /** `toSend()`'s output, as the person saw it. */
  text: z.string().trim().min(1).max(MAX_QUOTE_CHARS),
  ownKey: ownKeySchema.optional(),
});

/** One supplier's quote read into fields. Keeps nothing: the text arrives and is gone with the answer. */
export async function POST(request: Request) {
  try {
    const input = check(askSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

    // Before any allowance is counted: a refused quote sends nothing.
    const found = contactDetails(input.value.text);
    if (found) return NextResponse.json({ error: `That includes ${found}, which is never sent. Take it out and send again.` }, { status: 400 });

    const allowance = await allowanceFor(request, input.value.ownKey, MODELS.big);
    if (allowance instanceof NextResponse) return allowance;
    const { key, admin } = allowance;

    const read = await complete<unknown>(
      key,
      readMessages(input.value.text),
      {
        model: "big",
        effort: "low",
        max: 3000,
        pause: () => {},
        meter: (usage) => {
          requestLog(request).info({ call: "quote", ...usage }, "[quotes] usage");
          if (admin) after(recordUsage(admin, "quote", usage).catch((error) => requestLog(request).error({ err: error }, "[quotes] usage count")));
        },
      },
      READ_SCHEMA,
    );
    // Someone's own service may not keep to the schema.
    return NextResponse.json(readSchema.parse(read));
  } catch (error) {
    requestLog(request).error({ err: error }, "[quotes] POST /api/quotes/read");
    if (error instanceof ProviderError && error.resting) {
      return NextResponse.json({ error: "The AI service is busy. Try again in a few minutes." }, { status: 503 });
    }
    return NextResponse.json({ error: "That quote could not be read." }, { status: 500 });
  }
}
