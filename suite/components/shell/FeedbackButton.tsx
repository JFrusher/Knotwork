"use client";

import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import { Star } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { TOPICS, type Feedback } from "@/lib/feedback/schema";

const WORDS = ["", "Not for us", "Needs work", "It does the job", "Really good", "Love it"];

/**
 * The feedback box, open from the footer on every page. Stars, what it is
 * about, and an optional note. It saves nowhere in the browser: send it or
 * close it.
 */
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center sm:min-h-8 underline underline-offset-2 hover:text-charcoal"
      >
        Give feedback
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} labelledBy="feedback-title" width="max-w-md">
        <FeedbackForm onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

export function FeedbackForm({ onDone, heading = "How is Knotwork for you?", firstTopic = "other" }: { onDone: () => void; heading?: string; firstTopic?: Feedback["topic"] }) {
  const here = usePathname();
  const noteId = useId();
  const [rating, setRating] = useState(0);
  const [preview, setPreview] = useState(0);
  const [topic, setTopic] = useState<Feedback["topic"]>(firstTopic);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"editing" | "sending" | "sent">("editing");
  const [error, setError] = useState("");

  async function send() {
    setState("sending");
    setError("");
    const failed = (message: string) => {
      setState("editing");
      setError(message);
    };
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rating, topic, message, page: here } satisfies Feedback),
      });
      if (response.ok) return setState("sent");
      failed(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "Could not send that. Please try again.");
    } catch {
      failed("Could not reach Knotwork. Check your connection and try again.");
    }
  }

  if (state === "sent") {
    return (
      <div className="px-6 py-10 text-center">
        <svg viewBox="0 0 32 32" width="48" height="48" aria-hidden className="mx-auto text-gold">
          <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M9.5 16.5l4.5 4.5 8.5-9.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" className="animate-tick-draw motion-reduce:animate-none" />
        </svg>
        <h2 id="feedback-title" className="mt-4 text-xl">Thank you</h2>
        <p role="status" className="mt-2 text-sm text-slate">It reaches the person who builds Knotwork.</p>
        <button type="button" onClick={onDone} className="mt-6 inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 text-sm text-charcoal transition hover:bg-gold/25">
          Close
        </button>
      </div>
    );
  }

  const shown = preview || rating;
  return (
    <form
      className="space-y-5 px-6 py-6"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <h2 id="feedback-title" className="text-xl">{heading}</h2>
      <fieldset>
        <legend className="sr-only">Rating</legend>
        <div className="flex items-center gap-1" onMouseLeave={() => setPreview(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-1" onMouseEnter={() => setPreview(n)}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer sr-only" />
              <Star
                aria-hidden
                strokeWidth={1.5}
                // Keyed on the choice so the pop replays each time the star is picked.
                key={rating === n ? `on${n}` : `off${n}`}
                className={`size-9 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-charcoal ${
                  n <= shown ? "fill-gold text-gold" : "text-charcoal/30"
                } ${rating === n ? "animate-star-pop motion-reduce:animate-none" : ""}`}
              />
              <span className="sr-only">{n} of 5: {WORDS[n]}</span>
            </label>
          ))}
          <span aria-hidden className="ms-2 text-sm text-slate">{WORDS[shown]}</span>
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-xs tracking-widest text-slate uppercase">What is it about?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.entries(TOPICS) as [Feedback["topic"], string][]).map(([key, label]) => (
            <label key={key}>
              <input type="radio" name="topic" value={key} checked={topic === key} onChange={() => setTopic(key)} className="peer sr-only" />
              <span className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-charcoal/15 px-3 text-sm text-slate transition peer-checked:border-gold peer-checked:bg-gold/15 peer-checked:text-charcoal peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-charcoal hover:border-gold">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={noteId} className="mb-1 block text-xs tracking-widest text-slate uppercase">Anything to add? (optional)</label>
        <textarea
          id={noteId}
          value={message}
          maxLength={2000}
          rows={4}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="What worked, what did not, what is missing."
          className="w-full rounded border border-charcoal/15 bg-parchment px-2 py-1.5 text-sm text-charcoal focus:border-gold"
        />
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="inline-flex min-h-11 items-center rounded border border-charcoal/15 px-4 text-sm text-slate transition hover:border-gold hover:text-charcoal">
          Cancel
        </button>
        <button
          type="submit"
          disabled={rating === 0 || state === "sending"}
          className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 text-sm text-charcoal transition hover:bg-gold/25 disabled:opacity-50"
        >
          {state === "sending" ? "Sending…" : "Send"}
        </button>
      </div>
    </form>
  );
}
