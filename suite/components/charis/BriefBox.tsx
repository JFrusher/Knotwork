"use client";

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { briefWrite, readSeatingBrief, resetAnswers, WISHES, type SeatingBrief } from "@/lib/seating/brief";
import { QUESTIONS } from "@/lib/seating/questions";
import { describeRule } from "@/lib/assistant/makers";

/** What the seating plan has been told: the answers, the wishes in the couple's own words, and a way to take them back. */
export function BriefBox() {
  const doc = useKnotworkStore((s) => s.doc);
  const [open, setOpen] = useState(false);
  const brief = readSeatingBrief(doc);
  const answered = QUESTIONS.filter((q) => brief.answers[q.id] !== undefined);
  const wishes = brief.rules.map((rule, index) => ({ rule, index })).filter(({ rule }) => rule.by === WISHES);
  if (answered.length === 0 && wishes.length === 0 && !brief.skipped) return null;

  const write = (label: string, next: SeatingBrief) => {
    const { raw, setSlices } = useKnotworkStore.getState();
    setSlices([briefWrite(raw, next)], { label });
  };

  return (
    <div className="mt-3 rounded-xl border border-charcoal/10 bg-white/60 px-3 py-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 text-left text-sm text-charcoal">
        <ClipboardList size={13} className="text-gold" aria-hidden />
        Seating answers ({answered.length + wishes.length})
      </button>
      {open ? (
        <div className="mt-2 space-y-2 text-sm">
          <ul className="space-y-1">
            {answered.map((q) => (
              <li key={q.id} className="text-charcoal">
                {q.ask} <span className="text-slate">{q.choices.find((c) => c.id === brief.answers[q.id])?.label}</span>
              </li>
            ))}
            {wishes.map(({ rule, index }) => {
              const { name, to } = describeRule(doc, rule);
              return (
                <li key={index} className="flex items-center justify-between gap-2">
                  <span className="text-charcoal">{to ? `${name}: ${to}` : name}</span>
                  <button
                    type="button"
                    aria-label={`Remove wish: ${to ? `${name}, ${to}` : name}`}
                    onClick={() => write("Charis: removed a seating wish", { ...brief, rules: brief.rules.filter((_, i) => i !== index) })}
                    className="text-xs text-slate underline underline-offset-2 hover:text-charcoal"
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
          {answered.length > 0 || brief.skipped ? (
            <button
              type="button"
              onClick={() => write("Charis: cleared your seating answers", resetAnswers(brief))}
              className="rounded-full border border-gold/40 bg-white px-3 py-1 text-xs text-charcoal transition hover:border-gold"
            >
              Ask me the questions again
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
