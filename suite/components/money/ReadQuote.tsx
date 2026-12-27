"use client";

import { useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import type { Quote } from "@/lib/model/types";
import { assistantContext } from "@/lib/assistant/context";
import { currentOwnKey } from "@/lib/assistant/useOwnKey";
import { asOne, MAX_PAGES, MAX_QUOTE_CHARS, namedAgain, quoteFrom, toSend, type Read } from "@/lib/money/readQuote";
import { pdfContents, photoPage } from "@/lib/money/quoteFile";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Button } from "@/components/ui/controls";

const CONTROL = "w-full rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";
const TYPE_IT = "You can still type it in with Add a quote.";

/**
 * Words: `sent` is set once they have been shown them, and what is in that box is exactly what goes.
 * Pictures: `pages` are shown as they will go, and `reads` keeps those already read, so a failure loses none.
 */
type Draft = { original: string; sent: string | null; names: string[]; pages: string[]; reads: Read[] };
const EMPTY: Draft = { original: "", sent: null, names: [], pages: [], reads: [] };

/** A supplier's email, PDF or photo, read into a new quote. Nothing leaves until they have seen it and pressed send. */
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
    setDraft({ ...EMPTY, original, sent: text, names });
  };

  const fromFiles = async (files: File[]) => {
    setError("");
    setBusy(true);
    try {
      if (files.some((file) => file.type === "application/pdf")) {
        if (files.length > 1) return setError("Choose one PDF, or photos, not both.");
        const found = await pdfContents(files[0]!);
        setDraft({ ...EMPTY, ...("text" in found ? { original: found.text } : { pages: found.pages }) });
        if ("text" in found && found.wordless.length > 0) {
          setError(`Page ${found.wordless.join(", ")} has no words in it, only pictures, so it is left out. Photograph it if it has prices on.`);
        }
      } else if (files.length > MAX_PAGES) {
        setError(`${MAX_PAGES} pictures is the most that can be read at once.`);
      } else {
        setDraft({ ...EMPTY, pages: await Promise.all(files.map(photoPage)) });
      }
    } catch (failure) {
      setError(`${failure instanceof Error ? failure.message : "That file could not be opened."} ${TYPE_IT}`);
    } finally {
      setBusy(false);
    }
  };

  /** One request: the fields read, or null with the reason shown. */
  const ask = async (body: { text: string } | { image: string }, where = ""): Promise<Read | null> => {
    try {
      const response = await fetch("/api/quotes/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...body, ownKey: currentOwnKey() ?? undefined }),
      });
      const answer = (await response.json()) as Read & { error?: string };
      if (response.ok) return answer;
      setError(`${where}${answer.error} ${TYPE_IT}`);
    } catch {
      setError(`${where}That could not be sent. Check your connection and try again. ${TYPE_IT}`);
    }
    return null;
  };

  const finish = (read: Read) => {
    add(quoteFrom(read));
    setDraft(null);
    setToCheck(read.check);
  };

  const send = async (text: string, names: string[]) => {
    setError("");
    setBusy(true);
    const read = await ask({ text });
    if (read) finish(namedAgain(read, names));
    setBusy(false);
  };

  const sendPages = async (from: Draft) => {
    setError("");
    setBusy(true);
    const reads = [...from.reads];
    while (reads.length < from.pages.length) {
      // Kept as each arrives, so the button can say where it is and a failure keeps them.
      setDraft({ ...from, reads: [...reads] });
      const read = await ask({ image: from.pages[reads.length]! }, from.pages.length > 1 ? `Page ${reads.length + 1}: ` : "");
      if (!read) break;
      reads.push(read);
    }
    if (reads.length === from.pages.length) finish(asOne(reads));
    setBusy(false);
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
            setDraft(EMPTY);
          }}
        >
          Read an email, PDF or photo
        </Button>
      ) : (
        <div role="group" aria-label="Read a supplier's quote" className="flex flex-col gap-3 rounded-lg border border-gold p-3 text-sm text-slate">
          {draft.pages.length > 0 ? (
            <>
              <p>
                These pictures go to Groq, or to your own AI service if you added a key, just as you see them. Names, addresses and bank details on them cannot be taken out, so cover them and
                take the photo again if you would rather not send them.
              </p>
              <ul className="flex flex-wrap gap-2">
                {draft.pages.map((page, i) => (
                  <li key={i}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a data URL already at the size it is sent */}
                    <img src={page} alt={`Page ${i + 1} as it will be sent`} className="max-h-80 rounded border border-charcoal/15" />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button tone="primary" disabled={busy} onClick={() => void sendPages(draft)}>
                  {busy ? `Reading page ${draft.reads.length + 1} of ${draft.pages.length}…` : "Send and fill in a quote"}
                </Button>
                {!busy && draft.reads.length > 0 ? (
                  <Button onClick={() => finish(asOne(draft.reads, `Only ${draft.reads.length} of ${draft.pages.length} pages were read.`))}>Use the pages already read</Button>
                ) : null}
                <Button disabled={busy} onClick={() => setDraft(EMPTY)}>
                  Back
                </Button>
                <Button disabled={busy} onClick={() => setDraft(null)}>
                  Cancel
                </Button>
              </div>
            </>
          ) : draft.sent === null ? (
            <>
              <label className="flex flex-col gap-1">
                Paste their email
                <textarea autoFocus readOnly={busy} rows={8} value={draft.original} onChange={(event) => setDraft({ ...draft, original: event.target.value })} className={CONTROL} />
              </label>
              <label className="flex flex-col gap-1">
                Or choose a PDF, or photos of it
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  multiple
                  disabled={busy}
                  onChange={(event) => {
                    const files = [...(event.target.files ?? [])];
                    if (files.length) void fromFiles(files);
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
