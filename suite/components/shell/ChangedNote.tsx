"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Dialog } from "@/components/ui/Dialog";
import { NOTES, useChangedNotes } from "@/lib/changed/notes";
import { FeedbackForm } from "./FeedbackButton";

/** The box on a changed page. Who sees it is decided in `lib/changed/notes`. */
export function ChangedNote() {
  const path = usePathname();
  const due = useChangedNotes((s) => s.due);
  const dismiss = useChangedNotes((s) => s.dismiss);
  const [asking, setAsking] = useState(false);
  const note = NOTES.find((n) => n.path === path && due.includes(n.id));
  if (!note) return null;
  return (
    <section aria-label={note.title} className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-gold/10 px-4 py-3">
      <p className="text-sm text-charcoal">
        <span className="font-medium">{note.title}.</span> <span className="text-slate">{note.body}</span>
      </p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setAsking(true)} className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 text-sm font-medium text-charcoal hover:bg-gold/25">
          Tell us what you think
        </button>
        <button type="button" onClick={() => dismiss(note.id)} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          Got it
        </button>
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} labelledBy="feedback-title" width="max-w-md">
        <FeedbackForm onDone={() => setAsking(false)} heading="What do you think of the new page?" />
      </Dialog>
    </section>
  );
}
