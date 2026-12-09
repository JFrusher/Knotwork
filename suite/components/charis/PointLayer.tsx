"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Crosshair } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { assistantContext } from "@/lib/assistant/context";
import { CharisMark } from "./CharisMark";
import { useCharis } from "./useCharis";
import { SPRING } from "./usePanelFrame";
import { aboutOf, pointedAt, QUESTIONS, type About, type Pointed } from "@/lib/assistant/point";

/**
 * Point and ask: while pointing, a tap on a guest, table, task or job opens a
 * bubble beside it with questions about it, and "this" is what was tapped. The
 * page holds still meanwhile: a tap anywhere else, or Esc, stops pointing.
 */
export function PointLayer({ onAsk }: { onAsk: (text: string, about: Pointed) => void }) {
  const pointing = useCharis((s) => s.pointing);
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const [picked, setPicked] = useState<{ pointed: Pointed; rect: DOMRect } | null>(null);
  const [draft, setDraft] = useState("");
  const own = useRef<HTMLDivElement>(null);
  const about = useMemo(() => (picked ? aboutOf(doc, assistantContext(doc, raw), picked.pointed) : null), [picked, doc, raw]);

  useEffect(() => {
    if (!pointing) return;
    const stop = () => useCharis.getState().point(false);
    // Capturing, so a tap picks rather than drags a guest or opens a row.
    const take = (event: Event) => {
      const target = event.target as Element;
      if (own.current?.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type !== "click") return;
      const marked = target.closest("[data-charis]");
      const pointed = pointedAt(marked?.getAttribute("data-charis"));
      if (marked && pointed) setPicked({ pointed, rect: marked.getBoundingClientRect() });
      else stop();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      stop();
    };
    document.documentElement.classList.add("charis-pointing");
    for (const type of ["pointerdown", "mousedown", "click"]) window.addEventListener(type, take, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.documentElement.classList.remove("charis-pointing");
      for (const type of ["pointerdown", "mousedown", "click"]) window.removeEventListener(type, take, true);
      window.removeEventListener("keydown", key, true);
      setPicked(null);
      setDraft("");
    };
  }, [pointing]);

  // While she is answering, the question waits in the bubble: sent then, it would be lost.
  const busy = useCharis((s) => s.status === "thinking" || s.status === "streaming");
  const ask = (text: string) => {
    if (!picked || !text.trim() || busy) return;
    onAsk(text, picked.pointed);
    useCharis.getState().point(false);
  };

  return (
    <div ref={own}>
      <AnimatePresence>
        {pointing && !about ? (
          <motion.div
            key="hint"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={SPRING}
            className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full border border-gold/50 bg-charcoal py-2 pr-2 pl-4 text-sm text-parchment shadow-lg"
          >
            <Crosshair size={15} className="text-gold" aria-hidden />
            Point at a guest, table, task or job
            <button
              type="button"
              onClick={() => useCharis.getState().point(false)}
              className="rounded-full bg-parchment/10 px-3 py-1 text-xs transition hover:bg-parchment/20"
            >
              Cancel · Esc
            </button>
          </motion.div>
        ) : null}
        {pointing && picked && about ? (
          <motion.div
            key={`${picked.pointed.kind}:${picked.pointed.id}`}
            role="dialog"
            aria-label={`Ask Charis about ${about.shown}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={SPRING}
            style={bubbleAt(picked.rect)}
            className="fixed z-[60] w-80 rounded-[1.35rem] border border-gold/50 bg-parchment/95 p-3.5 shadow-[0_16px_40px_-12px_rgb(212_175_55/0.6)] backdrop-blur-xl"
          >
            <div className="flex items-center gap-2.5">
              <CharisMark state="idle" size={22} />
              <div className="min-w-0 flex-1 truncate font-display text-[1.05rem] text-charcoal">{about.shown}</div>
              <span className="text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">{KIND_WORDS[about.kind]}</span>
            </div>
            <div className="mt-2.5 flex flex-col items-start gap-1.5">
              {QUESTIONS[about.kind].map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={busy}
                  title={busy ? "Charis is still answering" : undefined}
                  onClick={() => ask(question)}
                  className="rounded-full border border-charcoal/10 bg-white/70 px-3 py-1 text-left text-sm text-charcoal transition hover:border-gold disabled:opacity-40"
                >
                  {question}
                </button>
              ))}
            </div>
            <form
              className="mt-2.5 flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                ask(draft);
              }}
            >
              <input
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Or ask about this…"
                aria-label={`Ask about ${about.shown}`}
                className="min-w-0 flex-1 rounded-full border border-charcoal/10 bg-white/80 px-3 py-1.5 text-sm text-charcoal outline-none focus:border-gold"
              />
              <button
                type="submit"
                aria-label="Ask"
                disabled={busy}
                title={busy ? "Charis is still answering" : undefined}
                className="grid size-8 place-items-center rounded-full bg-charcoal text-parchment disabled:opacity-40"
              >
                <ArrowUp size={15} />
              </button>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

const KIND_WORDS: Record<About["kind"], string> = { guest: "Guest", table: "Table", task: "Task", job: "On the day", block: "On the day" };

const BUBBLE_H = 280;

/** Beside what was tapped: below it if there is room, else above if there is, else over it; never off the screen. */
export function bubbleAt(rect: Pick<DOMRect, "left" | "top" | "bottom">, screen = { width: window.innerWidth, height: window.innerHeight }): CSSProperties {
  const left = Math.max(8, Math.min(rect.left, screen.width - 328));
  if (rect.bottom + 8 + BUBBLE_H <= screen.height - 8) return { left, top: rect.bottom + 8 };
  if (rect.top - 8 - BUBBLE_H >= 8) return { left, bottom: screen.height - rect.top + 8 };
  // Something tall on a short screen: from the top, scrolling inside if it must.
  return { left, top: 8, maxHeight: screen.height - 16, overflowY: "auto" };
}
