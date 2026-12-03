"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Mic, RotateCcw, Sparkles, Square } from "lucide-react";
import { clock, coach, PACE, spokenSeconds, type Coaching } from "@/lib/assistant/coach";
import { useVoice } from "./useVoice";

/**
 * Say the speech out loud and hear back how it went: the time, the pace, the
 * filler words, and what to work on. Measured on this device; Charis reads it
 * only if they ask her for notes.
 */

/** What fits in one message to her, with room for the question. */
const SENT_CHARS = 3600;

export function Rehearse({ script, onNotes, onClose }: { script: string; onNotes: (ask: string) => void; onClose: () => void }) {
  const started = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ said: string; coaching: Coaching } | null>(null);
  const voice = useVoice((said) => setResult({ said, coaching: coach(said, (Date.now() - started.current) / 1000) }));

  useEffect(() => {
    if (!voice.listening) return;
    const tick = window.setInterval(() => setElapsed((Date.now() - started.current) / 1000), 250);
    return () => window.clearInterval(tick);
  }, [voice.listening]);

  // Stopped with no words heard: the voice says nothing then, so the coaching says to check the microphone.
  const listened = useRef(false);
  useEffect(() => {
    if (listened.current && !voice.listening && !result) setResult({ said: "", coaching: coach("", (Date.now() - started.current) / 1000) });
    listened.current = voice.listening;
  }, [voice.listening, result]);

  const begin = () => {
    setResult(null);
    setElapsed(0);
    started.current = Date.now();
    void voice.start();
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-4 [scrollbar-width:thin]">
      <button type="button" onClick={onClose} className="flex items-center gap-1 text-xs text-slate transition hover:text-charcoal">
        <ArrowLeft size={13} /> Back to Charis
      </button>
      <h2 className="mt-2 font-display text-[1.6rem] leading-tight text-charcoal">Rehearse your speech</h2>
      <p className="mt-1 text-sm text-slate">
        Say it out loud as you will on the day. I&apos;ll time it and listen for pace and filler words.
        {script ? ` Written, it runs about ${clock(spokenSeconds(script))} at a comfortable pace.` : ""}
      </p>

      {voice.supported ? null : <p className="mt-4 text-sm text-warn">This browser can&apos;t listen. Try Chrome, Edge or Safari.</p>}

      <div className="mt-6 flex flex-col items-center">
        <div className="font-display text-5xl text-charcoal tabular-nums" aria-live="off">
          {clock(voice.listening ? elapsed : (result?.coaching.seconds ?? 0))}
        </div>
        <motion.button
          type="button"
          disabled={!voice.supported}
          onClick={() => (voice.listening ? voice.stop() : begin())}
          whileTap={{ scale: 0.95 }}
          style={{ "--level": voice.level } as CSSProperties}
          aria-label={voice.listening ? "Stop rehearsing" : result ? "Rehearse again" : "Start rehearsing"}
          className={`mt-4 grid size-20 place-items-center rounded-full text-charcoal shadow-[0_10px_30px_-8px_rgb(212_175_55/0.8)] transition disabled:opacity-40 ${voice.listening ? "bg-charcoal text-parchment" : "bg-gradient-to-br from-[#f6e7b0] to-gold"}`}
        >
          {voice.listening ? <Square size={22} fill="currentColor" /> : result ? <RotateCcw size={24} /> : <Mic size={26} />}
        </motion.button>
        <p className="mt-2 text-xs text-slate">{voice.listening ? "Listening… tap to stop" : result ? "Again" : "Tap and start speaking"}</p>
      </div>

      {voice.listening && voice.transcript ? <p className="mt-5 line-clamp-4 text-sm text-slate/80 italic">{voice.transcript}</p> : null}

      {result && !voice.listening ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat value={clock(result.coaching.seconds)} label="long" />
            <Stat value={String(result.coaching.pace)} label="words a minute" good={result.coaching.pace >= PACE.slow && result.coaching.pace <= PACE.fast} />
            <Stat value={String(result.coaching.fillers.reduce((sum, [, n]) => sum + n, 0))} label="filler words" />
          </div>
          <ul className="mt-4 space-y-1.5">
            {result.coaching.notes.map((note) => (
              <li key={note} className="rounded-xl bg-stone/60 px-3 py-2 text-sm text-charcoal">
                {note}
              </li>
            ))}
          </ul>
          {result.said ? (
            <button
              type="button"
              onClick={() =>
                onNotes(
                  `Notes on my speech, please: how to make it land. I said it in ${clock(result.coaching.seconds)} at ${result.coaching.pace} words a minute. As I said it:\n\n${result.said.slice(0, SENT_CHARS)}`,
                )
              }
              className="mt-4 flex items-center gap-2 rounded-full bg-charcoal px-4 py-2 text-sm text-parchment transition hover:bg-slate"
            >
              <Sparkles size={14} /> Ask Charis for notes
            </button>
          ) : null}
          <p className="mt-2 text-xs text-slate">Only if you ask: what you said goes to her with names as codes, like every question.</p>
        </motion.div>
      ) : null}
    </div>
  );
}

function Stat({ value, label, good }: { value: string; label: string; good?: boolean }) {
  return (
    <div className={`rounded-2xl border px-2 py-3 ${good === false ? "border-warn/30 bg-warn-soft/50" : "border-charcoal/5 bg-white/60"}`}>
      <div className="font-display text-2xl text-charcoal tabular-nums">{value}</div>
      <div className="text-[0.7rem] text-slate">{label}</div>
    </div>
  );
}
