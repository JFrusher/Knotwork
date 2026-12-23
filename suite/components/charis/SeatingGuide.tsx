"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, Armchair, HelpCircle } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { isComing, readGuests } from "@/lib/model/slices";
import { briefWrite, readSeatingBrief, resetAnswers } from "@/lib/seating/brief";
import { QUESTIONS, nextQuestion } from "@/lib/seating/questions";
import { SeatingInterview } from "./SeatingInterview";
import type { Turn } from "./useCharis";
import { WishesBox } from "./WishesBox";

const HOW: Array<[title: string, text: string]> = [
  ["Check your groups", "I use groups, households and plus-ones to keep people together. I will point out anyone left out. I never change them myself."],
  ["Answer a few questions", `${QUESTIONS.length} quick ones: children, the two sides, the top table. Each answer becomes a rule I keep, and you can change them any time.`],
  ["Look over my plan", "I show who goes where and why, and light the tables up on the floor plan. Nothing moves until you press the button. Try another gives a different plan, and you can untick anyone to leave them put."],
  ["Adjust by hand", "Drag anyone in Seating. Pin a guest to a table and I will never move them. Undo takes it all back."],
];

/**
 * The seating process as a place of its own, not a prompt in the chat: what
 * will happen first, then the steps with where you are in them.
 */
export function SeatingGuide({ onClose, reply }: { onClose: () => void; reply: (turn: Turn, live: boolean) => ReactNode }) {
  const doc = useKnotworkStore((s) => s.doc);
  const brief = readSeatingBrief(doc);
  const answered = Object.keys(brief.answers).length;
  const [intro, setIntro] = useState(answered === 0);
  // Bumped by Start again so the interview remounts with none of its old local state.
  const [run, setRun] = useState(0);
  const coming = Object.values(readGuests(doc)).filter(isComing).length;
  const planning = nextQuestion(brief) === null;
  const startAgain = () => {
    const { raw, setSlices } = useKnotworkStore.getState();
    setSlices([briefWrite(raw, resetAnswers(brief))], { label: "Charis: cleared your seating answers" });
    setIntro(false);
    setRun((n) => n + 1);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3 text-sm text-charcoal">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-medium">
          <Armchair size={15} className="text-gold" aria-hidden />
          Seat my guests
        </p>
        <div className="flex items-center gap-3 text-xs text-slate">
          {answered > 0 || brief.skipped ? (
            <button type="button" onClick={startAgain} className="underline underline-offset-2 hover:text-charcoal">
              Start again
            </button>
          ) : null}
          {intro ? null : (
            <button type="button" onClick={() => setIntro(true)} className="flex items-center gap-1 underline underline-offset-2 hover:text-charcoal">
              <HelpCircle size={12} aria-hidden /> How it works
            </button>
          )}
          <button type="button" onClick={onClose} className="flex items-center gap-1 underline underline-offset-2 hover:text-charcoal">
            <ArrowLeft size={12} aria-hidden /> Back to chat
          </button>
        </div>
      </div>

      {intro ? (
        <div className="mt-3">
          <p className="text-slate">
            I will seat {coming === 1 ? "your 1 guest" : `your ${coming} guests`} in four steps. It takes a couple of minutes, and nothing changes until you say so.
          </p>
          <ol className="mt-3 space-y-2.5">
            {HOW.map(([title, text], i) => (
              <li key={title} className="flex gap-2.5">
                <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-gold/20 text-xs">{i + 1}</span>
                <span>
                  <span className="font-medium">{title}.</span> <span className="text-slate">{text}</span>
                </span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setIntro(false)}
            className="mt-4 rounded-full bg-charcoal px-4 py-2 text-sm text-parchment transition hover:bg-slate"
          >
            {answered > 0 ? "Carry on" : "Start"}
          </button>
        </div>
      ) : (
        <div>
          <p aria-live="polite" className="mt-2 flex items-center gap-2 text-xs text-slate">
            <span className={planning ? "" : "font-medium text-charcoal"}>Questions {Math.min(answered, QUESTIONS.length)} of {QUESTIONS.length}</span>
            <span aria-hidden>›</span>
            <span className={planning ? "font-medium text-charcoal" : ""}>My plan</span>
          </p>
          <p className="mt-1 text-xs text-slate">
            {planning ? "Nothing moves until you press the button below." : "Each answer is saved as you go, and shapes the plan."}
          </p>
          <SeatingInterview key={run} />
          <WishesBox reply={reply} />
        </div>
      )}
    </div>
  );
}
