"use client";

import { useMemo } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import type { SliceName } from "@jfrusher/knotwork";
import { readNotes, withoutNote, withoutRule, type Note } from "@/lib/assistant/notes";

/** What the couple asked her to remember, each to forget with a tap; a rule goes with its note. */
export function Remembered() {
  const doc = useKnotworkStore((s) => s.doc);
  const notes = useMemo(() => readNotes(doc), [doc]);
  const forget = (note: Note) => {
    const { raw, setSlices } = useKnotworkStore.getState();
    const slices: Array<[SliceName, unknown]> = [["charis", withoutNote(raw["charis"], note.id)]];
    if (note.rule) slices.push(["seating", withoutRule(raw["seating"], note.rule)]);
    setSlices(slices, { label: "Charis: forgot something" });
  };
  if (notes.length === 0) return null;
  return (
    <div className="mt-5">
      <div className="mb-2 text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">What I remember</div>
      <ul className="space-y-1">
        {notes.map((note) => (
          <li key={note.id} className="flex items-center gap-2 rounded-xl border border-charcoal/5 bg-white/50 px-3 py-1.5 text-sm text-charcoal">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-gold" />
            <span className="min-w-0 flex-1">{note.text}</span>
            {note.rule ? (
              <span title="A seating rule: I check it on every move" className="shrink-0 rounded-full bg-gold/15 px-2 py-0.5 text-[0.65rem] tracking-wide text-charcoal uppercase">
                Rule
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => forget(note)}
              aria-label={`Forget “${note.text}”`}
              className="shrink-0 rounded-full px-2 py-0.5 text-xs text-slate transition hover:bg-stone hover:text-charcoal"
            >
              Forget
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
