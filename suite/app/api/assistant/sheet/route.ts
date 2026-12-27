import { after, NextResponse } from "next/server";
import { z } from "zod";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";
import { contactDetails } from "@/lib/assistant/guard";
import { events } from "@/lib/assistant/harness";
import { sheetPrompt } from "@/lib/assistant/prompt";
import { MODELS, stream } from "@/lib/assistant/provider";
import { ownKeySchema } from "@/lib/assistant/ownKey";
import { allowanceFor } from "@/lib/assistant/allowance";
import { recordUsage } from "@/lib/assistant/usage";
import { SHEET_CHARS, SHEET_MESSAGE_CHARS } from "@/lib/assistant/sheet";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { tokenSchema } from "@/lib/suppliers/schemas";
import { supplierStore } from "@/lib/suppliers/supabaseStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const askSchema = z.object({
  who: z.enum(["venue", "supplier"]),
  /** A supplier's link: they have no account, so the live link is what lets them ask. */
  token: tokenSchema.optional(),
  /** When the sheet they are reading was published. */
  publishedAt: z.string().max(40).optional(),
  facts: z.string().min(1).max(SHEET_CHARS, "That is too much for Charis to read."),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(SHEET_MESSAGE_CHARS) }))
    .min(1)
    .max(7)
    .refine((messages) => messages.at(-1)!.role === "user", "The last message must be the question."),
  ownKey: ownKeySchema.optional(),
});

/**
 * Charis for a venue or a supplier: one call to the small model, which has its
 * own token allowance, about one page of facts. No skills, offers or cards.
 */
export async function POST(request: Request) {
  try {
    const input = check(askSchema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { who, token, publishedAt, facts, messages, ownKey } = input.value;
    const found = contactDetails([facts, ...messages.map((m) => m.content)].join("\n"));
    if (found) return NextResponse.json({ error: `That includes ${found}, which the assistant never sends. Take it out and ask again.` }, { status: 400 });

    // Not open to anyone: it spends the allowance every couple shares.
    if (who === "venue") {
      if (!(await currentUser())) return NextResponse.json({ error: "Sign in to ask Charis about your venue.", signIn: true }, { status: 401 });
    } else {
      const client = await serverClient();
      const live = client && token ? await supplierStore(client).read(token) : null;
      if (!live) return NextResponse.json({ error: "This link is not live." }, { status: 404 });
      if (live.publishedAt !== publishedAt) return NextResponse.json({ error: "This sheet has changed. Reload the page, then ask again." }, { status: 409 });
    }

    const allowance = await allowanceFor(request, ownKey, MODELS.small);
    if (allowance instanceof NextResponse) return allowance;
    const { key, admin } = allowance;
    const counts: Promise<void>[] = [];
    if (admin) after(() => Promise.all(counts));

    const answered = events(
      async (send, pause) => {
        const words = await stream(key, [{ role: "system", content: sheetPrompt(who, facts) }, ...messages], {
          model: "small",
          effort: "low",
          max: 1024,
          pause,
          meter: (usage) => {
            requestLog(request).info({ call: who, ...usage }, "[assistant] usage");
            if (admin) counts.push(recordUsage(admin, who, usage).catch((error) => requestLog(request).error({ err: error }, "[assistant] usage count")));
          },
        });
        const reader = words.getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            send({ text: value });
          }
        } finally {
          void reader.cancel();
        }
      },
      (error) => requestLog(request).error({ err: error }, "[assistant] sheet"),
    );
    return new Response(answered.pipeThrough(new TextEncoderStream()), {
      headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
    });
  } catch (error) {
    requestLog(request).error({ err: error }, "[assistant] POST /api/assistant/sheet");
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
