import { after, NextResponse } from "next/server";
import { z } from "zod";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { complete, MODELS, ProviderError } from "@/lib/assistant/provider";
import { ownKeySchema } from "@/lib/assistant/ownKey";
import { allowanceFor } from "@/lib/assistant/allowance";
import { recordUsage } from "@/lib/assistant/usage";
import { MAX_PICTURE_CHARS, MAX_QUOTE_CHARS, READ_SCHEMA, readMessages, readSchema, withoutBank } from "@/lib/money/readQuote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const askSchema = z.union([
  /** `toSend()`'s output, as the person saw it. */
  z.object({ text: z.string().trim().min(1).max(MAX_QUOTE_CHARS), ownKey: ownKeySchema.optional() }),
  /** One page as a picture, shrunk in the browser. */
  z.object({ image: z.string().startsWith("data:image/jpeg;base64,").max(MAX_PICTURE_CHARS), ownKey: ownKeySchema.optional() }),
]);

/** One supplier's quote, or one page of it, read into fields. Keeps nothing: it arrives and is gone with the answer. */
export async function POST(request: Request) {
  let ownPicture = false;
  // Set when the answer ran into its ceiling, so what arrived is half a JSON.
  let cutShort = false;
  try {
    const input = check(askSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const asked = input.value;
    const picture = "image" in asked;

    // Before any allowance is counted: a refused quote sends nothing.
    const found = "text" in asked ? contactDetails(asked.text) : null;
    if (found) return NextResponse.json({ error: `That includes ${found}, which is never sent. Take it out and send again.` }, { status: 400 });

    const allowance = await allowanceFor(request, asked.ownKey, picture ? MODELS.photo : MODELS.big, picture);
    if (allowance instanceof NextResponse) return allowance;
    const { key, admin } = allowance;
    ownPicture = picture && asked.ownKey !== undefined;

    const read = await complete<unknown>(
      key,
      readMessages(asked),
      {
        // The photo model is allowed 1,000 tokens of answer a minute, and refuses to be asked for more.
        ...(picture ? { model: "photo", effort: "none", max: 1000 } : { model: "big", effort: "low", max: 3000 }),
        pause: () => {},
        meter: (usage) => {
          cutShort = usage.finish === "length";
          requestLog(request).info({ call: "quote", ...usage }, "[quotes] usage");
          if (admin) after(recordUsage(admin, "quote", usage).catch((error) => requestLog(request).error({ err: error }, "[quotes] usage count")));
        },
      },
      READ_SCHEMA,
    );
    // Someone's own service may not keep to the schema.
    return NextResponse.json(withoutBank(readSchema.parse(read)));
  } catch (error) {
    // A parse error, and a provider's own words, can quote the person's quote: neither is logged.
    const logged =
      error instanceof SyntaxError
        ? new Error("The model's answer was not JSON.")
        : error instanceof ProviderError
          ? new Error(`Assistant provider answered ${error.status} ${error.code}`)
          : error;
    requestLog(request).error({ err: logged }, "[quotes] POST /api/quotes/read");
    if (cutShort) return NextResponse.json({ error: "There is too much on that to read in one go." }, { status: 413 });
    if (error instanceof ProviderError && error.resting) {
      return NextResponse.json({ error: "The AI service is busy. Try again in a few minutes." }, { status: 503 });
    }
    // Not a wrong key or model name, which are 401 and 404.
    if (error instanceof ProviderError && ownPicture && [400, 415, 422].includes(error.status)) {
      return NextResponse.json({ error: "Your AI service would not read that picture. Its model may not read pictures." }, { status: 400 });
    }
    return NextResponse.json({ error: "That quote could not be read." }, { status: 500 });
  }
}
