"use client";

import { useState } from "react";
import { AnswerText } from "@/components/charis/Answer";
import { CharisMark } from "@/components/charis/CharisMark";
import { Button } from "@/components/ui/controls";
import { reveal } from "@/lib/assistant/context";
import { eachEvent } from "@/lib/assistant/events";
import { SHEET_MESSAGE_CHARS, supplierFacts } from "@/lib/assistant/sheet";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import { reportError } from "@/lib/sentry/report";

const OPENERS = ["What time do I arrive?", "What am I doing, and where?", "What is due before the day?"];

interface Exchange {
  asked: string;
  coded: string;
  answer: string;
  error?: string;
}

/** The small Charis on a supplier's sheet. She reads that sheet and nothing else; nothing is kept. */
export function SheetCharis({ sheet, token, publishedAt }: { sheet: CallSheet; token: string; publishedAt: string }) {
  const [said, setSaid] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const { facts, names, hide } = supplierFacts(sheet);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const next: Exchange = { asked: question.trim(), coded: hide(question.trim()), answer: "" };
    const at = said.length;
    const tell = (patch: Partial<Exchange>) => {
      Object.assign(next, patch);
      setSaid((all) => [...all.slice(0, at), { ...next }]);
    };
    const past = said.filter((e) => !e.error && e.answer).slice(-3);
    setDraft("");
    setBusy(true);
    tell({});
    try {
      const response = await fetch("/api/assistant/sheet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          who: "supplier",
          token,
          publishedAt,
          facts,
          messages: [
            ...past.flatMap((e) => [
              { role: "user", content: e.coded },
              { role: "assistant", content: hide(e.answer).slice(0, SHEET_MESSAGE_CHARS) },
            ]),
            { role: "user", content: next.coded },
          ],
        }),
      });
      if (!response.ok || !response.body) {
        const { error } = (await response.json().catch(() => ({}))) as { error?: string };
        // The server's words for a used-up allowance are for the couple; a supplier has nowhere to sign in.
        tell({ error: response.status === 429 ? "Charis cannot take more questions today. Ask whoever sent you this link." : (error ?? "Charis could not answer just now.") });
        return;
      }
      await eachEvent(response, (event) => {
        if ("text" in event) tell({ answer: next.answer + event.text });
        else if ("error" in event) tell({ error: event.error });
      });
      if (!next.error && !next.answer.trim()) tell({ error: "Charis had nothing to say to that. Try asking another way." });
    } catch (cause) {
      reportError(cause, "asking Charis from a supplier sheet");
      tell({ error: "Charis could not be reached. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="ask-charis" className="mb-6 rounded border border-charcoal/10 bg-stone/60 px-4 py-4">
      <h2 id="ask-charis" className="flex items-center gap-2 text-lg text-charcoal">
        <CharisMark state={busy ? "thinking" : "idle"} size={22} /> Ask Charis
      </h2>
      <p className="mt-1 text-sm text-slate">
        She answers from this sheet only. Your question and the sheet go to an AI service, with the couple’s names and yours swapped for codes.
      </p>
      <div role="log" className="mt-3 space-y-3">
        {said.map((e, i) => (
          <div key={i} className="text-sm">
            <p className="font-semibold text-charcoal">{e.asked}</p>
            {e.error ? <p className="text-danger">{e.error}</p> : e.answer ? <AnswerText text={reveal(e.answer, names, busy && i === said.length - 1)} /> : <p className="text-slate">Reading your sheet…</p>}
          </div>
        ))}
      </div>
      {said.length === 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {OPENERS.map((text) => (
            <Button key={text} onClick={() => void ask(text)}>
              {text}
            </Button>
          ))}
        </div>
      ) : null}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(draft);
        }}
      >
        <input
          aria-label="Ask Charis about your sheet"
          value={draft}
          maxLength={500}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Where do I need to be at 2pm?"
          className="min-w-0 flex-1 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold"
        />
        <Button tone="primary" disabled={busy || !draft.trim()} onClick={() => void ask(draft)}>
          Ask
        </Button>
      </form>
    </section>
  );
}
