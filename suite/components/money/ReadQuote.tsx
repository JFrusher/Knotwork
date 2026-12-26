"use client";

import { useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import type { Quote } from "@/lib/model/types";
import { assistantContext } from "@/lib/assistant/context";
import { currentOwnKey } from "@/lib/assistant/useOwnKey";
import { MAX_QUOTE_CHARS, namedAgain, quoteFrom, toSend, type Read } from "@/lib/money/readQuote";
import { pdfText } from "@/lib/money/pdfText";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Button } from "@/components/ui/controls";

const CONTROL = "w-full rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";
const TYPE_IT = "You can still type it in with Add a quote.";

/** `sent` is set once they have been shown it: what is in that box is exactly what goes. */
type Draft = { original: string; sent: string | null; names: string[] };

/** A supplier's email or typed PDF, read into a new quote. Nothing leaves until they have seen it and pressed send. */
export function ReadQuote({ add }: { add: (quote: Quote) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toCheck, setToCheck] = useState<string[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const open = draft !== null;
  // Closing takes its own buttons away: put the keyboard back where it was.
  useEffect(() => {
    if (opened.current && !open) box.current?.querySelector("button")?.focus();
    opened.current = open;
  }, [open]);

  const show = (original: string) => {
    const { doc, raw } = useKnotworkStore.getState();
    const { text, names } = toSend(original, assistantContext(doc, raw).people);
    setDraft({ original, sent: text, names });
  };

  const fromFile = async (file: File) => {
    setError("");
    setBusy(true);
    try {
      const text = await pdfText(file);
      if (text) setDraft({ original: text, sent: null, names: [] });
      else setError(`That PDF has no words in it, so it is probably a scan. ${TYPE_IT}`);
    } catch {
      setError(`That PDF could not be opened. ${TYPE_IT}`);
    } finally {
      setBusy(false);
    }
  };

  const send = async (text: string, names: string[]) => {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/quotes/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, ownKey: currentOwnKey() ?? undefined }),
      });
      const body = (await response.json()) as Read & { error?: string };
      if (!response.ok) return setError(`${body.error} ${TYPE_IT}`);
      const read = namedAgain(body, names);
      add(quoteFrom(read));
      setDraft(null);
      setToCheck(read.check);
    } catch {
      setError(`That could not be sent. Check your connection and try again. ${TYPE_IT}`);
    } finally {
      setBusy(false);
    }
  };

  const over = draft?.sent ? draft.sent.length - MAX_QUOTE_CHARS : 0;

  return (
    <div ref={box} className={open ? "w-full" : ""}>
      {draft === null ? (
        <Button
          icon={FileText}
          onClick={() => {
            setError("");
            setToCheck(null);
            setDraft({ original: "", sent: null, names: [] });
          }}
        >
          Read an email or PDF
        </Button>
      ) : (
        <div role="group" aria-label="Read a supplier's quote" className="flex flex-col gap-3 rounded-lg border border-gold p-3 text-sm text-slate">
          {draft.sent === null ? (
            <>
              <label className="flex flex-col gap-1">
                Paste their email
                <textarea autoFocus readOnly={busy} rows={8} value={draft.original} onChange={(event) => setDraft({ ...draft, original: event.target.value })} className={CONTROL} />
              </label>
              <label className="flex flex-col gap-1">
                Or choose a typed PDF
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void fromFile(file);
                  }}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button tone="primary" disabled={busy || !draft.original.trim()} onClick={() => show(draft.original)}>
                  Show what will be sent
                </Button>
                <Button disabled={busy} onClick={() => setDraft(null)}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              <p>
                This goes to Groq, the AI service Charis uses, or to your own if you added a key. Email addresses, phone numbers, web links, postcodes, bank details and the names in your wedding are
                taken out where they are written in the usual ways. Read it over and delete what you would rather not send, such as the name at the bottom of the email.
              </p>
              <label className="flex flex-col gap-1">
                What will be sent
                <textarea autoFocus rows={8} value={draft.sent} onChange={(event) => setDraft({ ...draft, sent: event.target.value })} className={CONTROL} />
              </label>
              {over > 0 ? <p className="text-danger">That is {over.toLocaleString("en-GB")} characters too long. Delete the parts that are not the quote.</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button tone="primary" disabled={busy || over > 0 || !draft.sent.trim()} onClick={() => void send(draft.sent!, draft.names)}>
                  {busy ? "Reading…" : "Send and fill in a quote"}
                </Button>
                <Button disabled={busy} onClick={() => setDraft({ ...draft, sent: null })}>
                  Back
                </Button>
                <Button disabled={busy} onClick={() => setDraft(null)}>
                  Cancel
                </Button>
              </div>
            </>
          )}
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div role="status" className="text-sm text-slate">
        {toCheck ? (
          <>
            <p className="mt-2">Added above. Check every figure against what they sent.</p>
            <ul className="list-disc pl-5">
              {toCheck.map((said) => (
                <li key={said}>{said}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
}
