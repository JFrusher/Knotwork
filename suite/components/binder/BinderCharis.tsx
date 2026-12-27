"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, X } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { BINDER_SKILL } from "@/lib/assistant/skills";
import { useAllow } from "@/lib/assistant/useAllow";
import { useCharis } from "@/components/charis/useCharis";
import { useVoice } from "@/components/charis/useVoice";
import { useSpeech } from "@/components/charis/useSpeech";
import { CharisMark } from "@/components/charis/CharisMark";
import { AnswerText } from "@/components/charis/Answer";
import { CharisReport } from "@/components/charis/CharisReport";
import { answerText } from "@/components/charis/Charis";
import { Shows, StayHere } from "@/components/charis/Show";
import { ListeningOrb } from "./ListeningOrb";

/** One tap each, for what is asked most on the day. */
/** A press this long on the mic is a hold (talk until let go); shorter is a tap (toggle). */
const HOLD_MS = 400;
export const QUICK =["What's on now and next?", "Who's doing the next job?", "Who should I ring?"];

export const NOW = "Here is what's on now and next. [[show:day]]";

export const NO_SIGNAL = "No signal here, and I need it to answer. Day, Ring and Find still work from this phone.";

/**
 * Charis for the day: a bar at the foot of the Binder to talk or type to, and
 * her answer as a card to read at a glance, not a conversation. She is the
 * Binder's own: she knows only the day, offers to change nothing, and is
 * asked as "binder", so she is never routed to a planning skill.
 */
export function BinderCharis() {
  return useAllow().level === "off" ? null : <Bar />;
}

function Bar() {
  const status = useCharis((s) => s.status);
  const turns = useCharis((s) => s.turns);
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const spoken = useRef(false);
  /** Counts answers spoken, so only the latest may start listening again. */
  const conversation = useRef(0);
  const pressedAt = useRef<number | null>(null);
  const speech = useSpeech();

  const send = (text: string, aloud = false) => {
    const question = text.trim();
    if (!question) return;
    conversation.current++;
    setDraft("");
    setOpen(true);
    speech.hush();
    spoken.current = aloud;
    // The run of the day is on this phone: no model, no signal, no wait for the free tier's minute.
    if (question === QUICK[0]) useCharis.getState().aside(question, NOW);
    else if (!navigator.onLine) useCharis.getState().aside(question, NO_SIGNAL);
    else void useCharis.getState().ask(question, doc, raw, "binder", { skill: BINDER_SKILL });
  };
  const voice = useVoice((text) => send(text, true));

  const answer = turns.at(-1);
  const question = turns.at(-2);
  const live = status !== "idle";
  // Asked aloud, answered aloud, then listening again: hands free until they stop talking or tap the mic.
  useEffect(() => {
    if (status !== "idle" || !spoken.current || answer?.role !== "assistant") return;
    spoken.current = false;
    const turn = ++conversation.current;
    speech.say(answer.error ?? answerText(answer), () => {
      // A new question, or a tap on the mic, has moved on from this answer.
      if (conversation.current === turn && !document.querySelector("dialog[open]")) void voice.start();
    });
  }, [status, answer, speech, voice]);
  useEffect(() => {
    if (voice.listening) speech.hush();
  }, [voice.listening, speech]);

  // A tap ends the conversation: she stops talking and does not listen again.
  const toggleMic = () => {
    conversation.current++;
    speech.hush();
    if (voice.listening) voice.stop();
    else void voice.start();
  };
  const releaseMic = () => {
    if (pressedAt.current !== null && Date.now() - pressedAt.current >= HOLD_MS) voice.stop();
    pressedAt.current = null;
  };

  const showing = open && answer?.role === "assistant";
  return (
    <>
    <ListeningOrb listening={voice.listening} level={voice.level} transcript={voice.transcript} />
    <aside aria-label="Ask about the day" className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-charcoal/10 bg-parchment/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      {showing ? (
        <section aria-label="Charis" className="max-h-[60dvh] overflow-y-auto border-b border-charcoal/10 px-4 py-3">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 truncate text-xs text-slate">{question?.text}</p>
            <button type="button" aria-label="Close answer" onClick={() => setOpen(false)} className="-mt-2 -mr-2 grid min-h-11 min-w-11 place-items-center text-slate">
              <X size={18} aria-hidden />
            </button>
          </div>
          {answer.error ? (
            <p className="text-base text-warn">{answer.error}</p>
          ) : !answer.text ? (
            <div className="flex items-center gap-3 text-slate" aria-busy>
              <CharisMark state="thinking" size={30} />
              <span className="animate-pulse">{answer.steps?.at(-1) ?? "Looking at the day…"}</span>
            </div>
          ) : (
            <>
              <div className="text-lg leading-snug text-charcoal">
                <AnswerText text={answerText(answer, live)} />
              </div>
              {live ? null : (
                <StayHere.Provider value>
                  <Shows text={answer.text} ids={answer.ids ?? {}} onGo={() => setOpen(false)} />
                </StayHere.Provider>
              )}
            </>
          )}
          {live ? null : <CharisReport
              key={answer.id}
              onOpen={() => {
                conversation.current++;
                speech.hush();
                voice.cancel();
              }}
            />}
          <p className="sr-only" role="status">
            {!live && answer.text ? answerText(answer) : ""}
          </p>
        </section>
      ) : (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3">
          {QUICK.map((text) => (
            <button
              key={text}
              type="button"
              disabled={live}
              onClick={() => send(text)}
              className="min-h-11 shrink-0 rounded-full border border-charcoal/15 bg-white/70 px-4 text-sm text-charcoal disabled:opacity-50"
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {voice.supported ? null : <p className="px-4 pt-2 text-xs text-slate">Talking to Charis needs Chrome, Edge or Safari.</p>}
      <form
        className="flex items-center gap-2 px-4 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        {voice.supported ? (
          <button
            type="button"
            aria-label={voice.listening ? "Stop listening" : "Talk to Charis"}
            aria-pressed={voice.listening}
            onPointerDown={() => {
              // Pressing starts her listening; letting go after a hold sends it. A quick tap leaves her listening.
              toggleMic();
              pressedAt.current = voice.listening ? null : Date.now();
            }}
            onPointerUp={releaseMic}
            onPointerCancel={releaseMic}
            // Pointer presses are handled above; a click with no pointer is the keyboard.
            onClick={(event) => {
              if (event.detail === 0) toggleMic();
            }}
            onContextMenu={(event) => event.preventDefault()}
            className={`grid size-12 shrink-0 touch-none select-none place-items-center rounded-full [-webkit-touch-callout:none] ${voice.listening ? "bg-gold text-charcoal" : "bg-charcoal text-parchment"}`}
          >
            {voice.listening ? <CharisMark state="listening" size={30} level={voice.level} /> : <Mic size={20} aria-hidden />}
          </button>
        ) : null}
        <input
          type="text"
          aria-label="Ask Charis"
          enterKeyHint="send"
          autoComplete="off"
          placeholder={voice.listening ? voice.transcript || "Listening…" : "Where is Aunt Jo sitting?"}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-h-12 min-w-0 flex-1 rounded-full border border-charcoal/15 bg-white/70 px-4 text-base text-charcoal"
        />
        <button type="submit" aria-label="Ask" disabled={live || !draft.trim()} className="grid size-12 shrink-0 place-items-center rounded-full bg-gold text-charcoal disabled:opacity-40">
          <ArrowUp size={20} aria-hidden />
        </button>
      </form>
    </aside>
    </>
  );
}
