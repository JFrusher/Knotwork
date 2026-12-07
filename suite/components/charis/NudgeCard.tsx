"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Sparkles, X } from "lucide-react";
import { useAllow } from "@/lib/assistant/useAllow";
import { useNudges, watchNudges } from "@/lib/nudges/useNudges";
import type { Nudge } from "@/lib/nudges/rules";
import { useCharis } from "./useCharis";

/**
 * What a change means elsewhere, put to the person once they pause: tasks for
 * the Checklist and yes-or-no questions, all ticked, all theirs to untick.
 * Apply writes what is left as one undo. Charis is asked only if they tap.
 */
export function NudgeCard({ onAsk }: { onAsk: (text: string) => void }) {
  useEffect(() => watchNudges(), []);
  const queue = useNudges((s) => s.queue);
  const charisOpen = useCharis((s) => s.open);
  const allow = useAllow();

  // Only what her level and permissions let her offer, here as in chat.
  const shown = useMemo(() => {
    if (allow.level !== "nudges" && allow.level !== "full") return [];
    return queue
      .filter((nudge) => allow.reads[nudge.area])
      .map((nudge) => ({
        ...nudge,
        tasks: allow.changes.checklist ? nudge.tasks : [],
        questions: nudge.questions.filter((q) => allow.reads[q.area] && allow.changes[q.area]),
      }))
      .filter((nudge) => nudge.tasks.length + nudge.questions.length > 0);
  }, [queue, allow]);

  const nudge = shown[0];
  return (
    <AnimatePresence>
      {nudge && !charisOpen ? <Card key={nudge.key} nudge={nudge} more={shown.length - 1} onAsk={onAsk} /> : null}
    </AnimatePresence>
  );
}

function Card({ nudge, more, onAsk }: { nudge: Nudge; more: number; onAsk: (text: string) => void }) {
  const { apply, dismiss } = useNudges.getState();
  const [offTasks, setOffTasks] = useState<Set<string>>(new Set());
  const [noTo, setNoTo] = useState<Set<string>>(new Set());
  const flip = (set: Set<string>, key: string) => {
    const next = new Set(set);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  const tasks = nudge.tasks.filter((task) => !offTasks.has(task));
  const yes = nudge.questions.filter((q) => !noTo.has(q.ask));
  const nothing = tasks.length + yes.length === 0;

  return (
    <motion.section
      aria-label="Charis noticed"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
      className="fixed right-5 bottom-24 z-50 w-[min(24rem,calc(100vw-2.5rem))] rounded-[1.35rem] bg-gradient-to-br from-gold/70 via-gold/20 to-gold/60 p-px shadow-[0_16px_40px_-14px_rgb(212_175_55/0.7)]"
    >
      <div className="rounded-[calc(1.35rem-1px)] bg-gradient-to-b from-white to-parchment p-4">
        <div className="flex items-start gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f6e7b0] to-gold text-charcoal">
            <Sparkles size={14} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">Because of what you changed{more ? ` · ${more} more` : ""}</div>
            <div className="font-display text-[1.05rem] leading-snug text-charcoal">{nudge.title}</div>
          </div>
          <button type="button" onClick={() => dismiss(nudge.key)} aria-label="Not now" title="Not now" className="grid size-7 shrink-0 place-items-center rounded-full text-slate transition hover:bg-charcoal/5 hover:text-charcoal">
            <X size={15} aria-hidden />
          </button>
        </div>

        {nudge.questions.length ? (
          <ul className="mt-3 space-y-1.5">
            {nudge.questions.map((q) => {
              const isYes = !noTo.has(q.ask);
              return (
                <li key={q.ask} className="flex items-center gap-2.5 rounded-xl bg-stone/60 px-2.5 py-1.5">
                  <span className="min-w-0 flex-1 text-sm text-charcoal">{q.ask}</span>
                  <span role="group" aria-label={q.ask} className="flex shrink-0 rounded-full bg-white p-0.5 shadow-[0_0_0_1px_rgb(28_25_23/0.08)]">
                    {(["Yes", "No"] as const).map((answer) => {
                      const on = (answer === "Yes") === isYes;
                      return (
                        <button
                          key={answer}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            if (!on) setNoTo(flip(noTo, q.ask));
                          }}
                          className={`rounded-full px-2.5 py-0.5 text-xs transition ${on ? "bg-charcoal text-parchment" : "text-slate hover:text-charcoal"}`}
                        >
                          {answer}
                        </button>
                      );
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}

        {nudge.tasks.length ? (
          <>
            <div className="mt-3 text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">Add to your Checklist</div>
            <ul className="mt-1.5 space-y-1.5">
              {nudge.tasks.map((task) => {
                const kept = !offTasks.has(task);
                return (
                  <li key={task}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={kept}
                      onClick={() => setOffTasks(flip(offTasks, task))}
                      className="flex w-full items-center gap-2.5 rounded-xl bg-stone/60 px-2.5 py-1.5 text-left"
                    >
                      <span className={`grid size-5 shrink-0 place-items-center rounded-md border transition ${kept ? "border-gold bg-gold text-charcoal" : "border-charcoal/20 bg-white"}`}>
                        {kept ? <Check size={12} aria-hidden /> : null}
                      </span>
                      <span className={`min-w-0 flex-1 text-sm ${kept ? "text-charcoal" : "text-slate line-through"}`}>{task}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={nothing}
            onClick={() => apply(nudge, { tasks, yes })}
            className="rounded-full bg-charcoal px-4 py-2 text-sm text-parchment shadow-[0_6px_16px_-6px_rgb(28_25_23/0.6)] transition hover:bg-slate disabled:opacity-40"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              dismiss(nudge.key);
              onAsk(nudge.ask);
            }}
            className="rounded-full border border-charcoal/10 px-3 py-2 text-sm text-charcoal transition hover:border-gold/60"
          >
            Ask Charis
          </button>
          <span className="ml-auto text-[0.7rem] text-slate">Nothing changes until you apply.</span>
        </div>
      </div>
    </motion.section>
  );
}
