"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Crosshair, Maximize2, Mic, Minimize2, PanelRightClose, PanelRightOpen, RotateCcw, Square, X } from "lucide-react";
import { useKnotworkStore, type HistoryEntry } from "@/lib/store/useKnotworkStore";
import { assistantContext, reveal } from "@/lib/assistant/context";
import { CharisMark, type MarkState } from "./CharisMark";
import { AnswerCards, AnswerText } from "./Answer";
import { ActionCard } from "./ActionCard";
import { SeatingGuide } from "./SeatingGuide";
import { wantsInterview } from "@/lib/seating/questions";
import { briefWrite, readSeatingBrief } from "@/lib/seating/brief";
import { Remembered } from "./Remembered";
import { useAllow } from "@/lib/assistant/useAllow";
import { mayDo } from "@/lib/assistant/allow";
import { SinceLast } from "./SinceLast";
import { RippleCard } from "./RippleCard";
import { Shows } from "./Show";
import { showsIn } from "@/lib/assistant/show";
import { NowNext } from "./NowNext";
import { Rehearse } from "./Rehearse";
import { nextIn } from "@/lib/assistant/next";
import { offerIn, offers, ON_REQUEST, pinsFor, type ActionId, type Steer } from "@/lib/assistant/actions";
import { nextMessage, pageName, suggestionsFor, walk } from "./suggestions";
import { unechoed, useCharis, type AskOptions, type Turn } from "./useCharis";
import { useVoice } from "./useVoice";
import { useSpeech } from "./useSpeech";
import { WhoSheReads } from "./WhoSheReads";
import { useFollow } from "./useFollow";
import { SkillChips, SkillPill, SlashMenu, Steps, slashMatches } from "./Skills";
import { brief } from "@/lib/assistant/brief";
import { SKILLS, type SkillId } from "@/lib/assistant/skills";
import { todayIso } from "@/lib/dates";
import { broken, cannotKeep, readNotes, ruleIn, toRemember, withNote, withRule, type Note } from "@/lib/assistant/notes";
import { readSeating } from "@/lib/model/slices";
import { briefRulesFrom } from "@/lib/assistant/drafts";
import { newId } from "@/lib/model/ids";
import { aboutOf, pointedAt, QUESTIONS, type About, type Pointed } from "@/lib/assistant/point";
import type { SliceName } from "@jfrusher/knotwork";
import styles from "./charis.module.css";
import { NudgeCard } from "./NudgeCard";
import { DOCK_WIDTH, fitBox, fitDock, setFrame, track, usePanelFrame, type Box } from "./usePanelFrame";

/**
 * Charis, the assistant: a mark in the corner of every page that opens into a
 * capsule over whatever you are doing, and docks to the side for a longer
 * conversation. On a phone, a sheet from the bottom.
 *
 * Summoned by the mark (tap to type, press and hold to talk), ⌘/Ctrl J, holding
 * Space anywhere that is not a text field, or "Ask Charis" in ⌘K.
 */
const SPRING = { type: "spring", stiffness: 380, damping: 34, mass: 0.9 } as const;

/** At Off, as this person chose in Settings, there is no Charis at all: nothing to open, nothing sent. */
export function Charis() {
  return useAllow().level === "off" ? null : <CharisPanel />;
}

function CharisPanel() {
  const { open, docked, status, turns, show, hide, setDocked, ask, stop } = useCharis();
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const pathname = usePathname();
  const [draft, setDraft] = useState("");
  // Who the person chose for a name in the draft: folded name to code (null: not a guest).
  const [picks, setPicks] = useState<Record<string, string | null>>({});
  // The skill the person picked for their next question, if any.
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [tall, setTall] = useState(false);
  // Rehearsing a speech out loud: the words to time it against, or "" with none.
  const [rehearsing, setRehearsing] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech();
  // Asked aloud: answered aloud.
  const spoken = useRef(false);
  const allowed = useAllow();
  // The guided seating flow, where she may change seating.
  const guiding = useCharis((s) => s.guide) && mayDo(allowed, "seat-unseated");
  const frame = usePanelFrame();
  const panel = useRef<HTMLElement>(null);
  // Moved and sized only as a floating box on a screen wider than a phone; a phone keeps the sheet.
  const placed = !docked && frame.screen.width >= 640 ? frame.float : null;
  const from = (): Box => {
    const rect = panel.current!.getBoundingClientRect();
    return placed ?? { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  };
  const moveBy = (dx: number, dy: number, start = from()) => setFrame({ float: fitBox({ ...start, x: start.x + dx, y: start.y + dy }, frame.screen) });
  const sizeBy = (dw: number, dh: number, start = from()) => setFrame({ float: fitBox({ ...start, w: start.w + dw, h: start.h + dh }, frame.screen) });
  const dockBy = (dw: number, start = frame.dock) => setFrame({ dock: fitDock(start + dw, frame.screen) });

  const send = (text: string, options: AskOptions = {}) => {
    setDraft("");
    setPicks({});
    setSkill(null);
    speech.hush();
    const note = toRemember(text);
    if (note) remember(text, note, options.picks);
    else void ask(text, doc, raw, pageName(pathname), options);
  };
  // "Remember that…" is kept here, in the wedding, with no call to her: she has it from the next question on.
  // Two guests to keep apart or together is a seating rule too, checked on every move.
  const remember = (said: string, note: string, picks: Record<string, string | null> = {}) => {
    if (!allowed.remember) return useCharis.getState().aside(said, "Remembering is off in Settings, under Charis, so I won't keep that.");
    const why = cannotKeep(note, readNotes(doc));
    if (why) return useCharis.getState().aside(said, why);
    const { people, ids } = assistantContext(doc, raw);
    const rule = ruleIn(note, people, ids, readSeating(doc).constraints, picks);
    const id = newId("cst");
    const slices: Array<[SliceName, unknown]> = [["charis", withNote(raw["charis"], note, rule ? id : undefined)]];
    if (rule) slices.push(["seating", withRule(raw["seating"], rule, id, note)]);
    useKnotworkStore.getState().setSlices(slices, { label: "Charis: something to remember" });
    useCharis
      .getState()
      .aside(
        said,
        rule
          ? `I'll remember that, and hold you to it: it's a seating rule now, and I'll speak up if a move ${rule.kind === "apart" ? "puts them at one table" : "splits them up"}.`
          : "I'll remember that. You'll find it under What I remember when you start a new conversation.",
      );
  };
  const voice = useVoice((text) => {
    spoken.current = true;
    send(text, { skill: skill ?? undefined });
  });
  // The page under a floating panel is what they point at, so the panel steps aside.
  const startPointing = () => {
    if (!docked) hide();
    useCharis.getState().point(true);
  };
  const pickSkill = (id: SkillId) => {
    setSkill(id);
    setDraft("");
    input.current?.focus();
  };

  // When an answer she was asked aloud is whole, she says it, then listens for the reply: hands-free, as on the day.
  const last = turns.at(-1);
  useEffect(() => {
    if (status !== "idle" || !spoken.current || last?.role !== "assistant") return;
    spoken.current = false;
    speech.say(last.error ?? answerText(last), () => {
      if (useCharis.getState().open && useCharis.getState().status === "idle") void voiceRef.current.start();
    });
  }, [status, last, speech]);
  useEffect(() => {
    if (!open || voice.listening) speech.hush();
  }, [open, voice.listening, speech]);
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    useCharis.setState({ available: true });
    return () => useCharis.setState({ available: false });
  }, []);

  // ⌘/Ctrl J, Escape, and holding Space to talk.
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  useEffect(() => {
    // Space belongs to whatever has focus: typing, and pressing a button or link.
    const typing = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest("input, textarea, select, button, a[href], summary, [role='button']") !== null);
    const down = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        if (useCharis.getState().open) useCharis.getState().hide();
        else useCharis.getState().show();
      } else if (event.key === "Escape" && useCharis.getState().open && !useCharis.getState().docked) {
        useCharis.getState().hide();
      } else if (
        event.code === "Space" &&
        !event.repeat &&
        !event.defaultPrevented &&
        voiceRef.current.supported &&
        useCharis.getState().status === "idle" &&
        !typing(event.target) &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        useCharis.getState().show();
        void voiceRef.current.start();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space" && voiceRef.current.listening) voiceRef.current.stop();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    if (open && !voice.listening) input.current?.focus({ preventScroll: true });
  }, [open, docked, voice.listening]);

  // Docked, she takes a column of the page rather than covering it.
  const dockedOpen = open && docked;
  useEffect(() => {
    document.documentElement.classList.toggle("charis-docked", dockedOpen);
    return () => document.documentElement.classList.remove("charis-docked");
  }, [dockedOpen]);
  useEffect(() => document.documentElement.style.setProperty("--charis-dock-w", `${frame.dock}px`), [frame.dock]);

  const mark: MarkState = voice.listening ? "listening" : status === "thinking" || status === "streaming" ? "thinking" : "idle";
  const busy = status === "thinking" || status === "streaming";

  return (
    <>
      <AnimatePresence>
        {voice.listening ? (
          <motion.div
            key="edge"
            className={styles.edge}
            style={{ "--level": voice.level } as CSSProperties}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.5 } }}
            aria-hidden
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {!open ? <Orb key="orb" onOpen={show} voice={voice} /> : null}
      </AnimatePresence>

      <RuleWatch />

      <NudgeCard
        onAsk={(text) => {
          show();
          send(text);
        }}
      />

      <PointLayer onAsk={(text, about) => send(text, { about })} />

      <AnimatePresence>
        {open ? (
          <motion.section
            key="panel"
            ref={panel}
            layoutId="charis"
            // Springs between floating and docked, but follows a drag at once.
            layoutDependency={`${docked} ${tall}`}
            aria-label="Charis, your wedding assistant"
            transition={SPRING}
            style={
              placed
                ? { borderRadius: 28, left: placed.x, top: placed.y, width: placed.w, height: placed.h, right: "auto", bottom: "auto", maxHeight: "none", margin: 0 }
                : { borderRadius: docked ? 0 : 28 }
            }
            className={[
              "fixed z-50 flex flex-col overflow-hidden border border-charcoal/10 bg-parchment/90 text-slate backdrop-blur-2xl backdrop-saturate-150",
              styles.glow,
              busy ? styles.thinking : "",
              docked
                ? // Docking is for wide screens; narrower, the same panel is the bottom sheet.
                  "inset-x-0 bottom-0 max-h-[88dvh] w-full lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:top-[var(--shell-header-h)] lg:max-h-none lg:w-[var(--charis-dock-w)] lg:border-y-0 lg:border-r-0"
                : `inset-x-0 bottom-0 mx-auto max-h-[88dvh] w-full !rounded-b-none sm:bottom-6 sm:max-h-[min(42rem,calc(100dvh-7rem))] sm:w-[min(40rem,calc(100vw-2rem))] sm:!rounded-b-[28px] ${tall ? "h-[100dvh] max-h-none sm:h-auto" : ""}`,
            ].join(" ")}
          >
            {busy ? <div aria-hidden className={`absolute inset-x-0 top-0 h-px ${styles.sheen}`} /> : null}

            {docked ? (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Charis's width"
                aria-valuenow={Math.round(frame.dock)}
                aria-valuemin={320}
                aria-valuemax={Math.round(frame.screen.width / 2)}
                tabIndex={0}
                title="Drag to make Charis wider or narrower · double-click for the usual width"
                onPointerDown={(event) => {
                  const start = frame.dock;
                  track(event, (dx) => dockBy(-dx, start));
                }}
                onDoubleClick={() => setFrame({ dock: DOCK_WIDTH })}
                onKeyDown={(event) => {
                  const step = { ArrowLeft: 16, ArrowRight: -16 }[event.key];
                  if (step === undefined) return;
                  event.preventDefault();
                  dockBy(step);
                }}
                className="absolute inset-y-0 left-0 z-10 hidden w-2 cursor-col-resize transition hover:bg-gold/30 focus-visible:bg-gold/40 lg:block"
              />
            ) : (
              <button
                type="button"
                aria-label="Resize Charis: arrow keys to resize, Alt and arrow keys to move"
                title="Drag to resize · double-click for the usual size and place"
                onPointerDown={(event) => {
                  const start = from();
                  track(event, (dx, dy) => sizeBy(dx, dy, start));
                }}
                onDoubleClick={() => setFrame({ float: null })}
                onKeyDown={(event) => {
                  const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
                  if (!step) return;
                  event.preventDefault();
                  if (event.altKey) moveBy(step[0]!, step[1]!);
                  else sizeBy(step[0]!, step[1]!);
                }}
                className="absolute right-0 bottom-0 z-10 hidden size-5 cursor-nwse-resize rounded-br-[28px] text-charcoal/25 transition hover:text-charcoal/60 focus-visible:text-charcoal sm:block"
              >
                <svg viewBox="0 0 20 20" aria-hidden className="size-full">
                  <path d="M15 9 9 15M15 13l-2 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            )}

            {/* Phones: a handle to pull the sheet up to the whole screen. */}
            {!docked ? (
              <button
                type="button"
                onClick={() => setTall(!tall)}
                aria-label={tall ? "Make smaller" : "Full screen"}
                className="mx-auto mt-2 block h-1.5 w-10 shrink-0 rounded-full bg-charcoal/15 sm:hidden"
              />
            ) : null}

            <motion.div
              className="flex min-h-0 flex-1 flex-col"
              initial={{ opacity: 0, filter: "blur(6px)" }}
              animate={{ opacity: 1, filter: "blur(0px)", transition: { delay: 0.12, duration: 0.3 } }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <Bar
                mark={mark}
                status={voice.listening ? "listening" : status}
                docked={docked}
                tall={tall}
                started={turns.length > 0}
                onPoint={startPointing}
                onDock={() => setDocked(!docked)}
                onTall={() => setTall(!tall)}
                onClear={() => {
                  stop();
                  useCharis.setState({ turns: [] });
                }}
                onClose={hide}
                onGrab={
                  docked
                    ? undefined
                    : (event) => {
                        const start = from();
                        track(event, (dx, dy) => moveBy(dx, dy, start));
                      }
                }
                onHome={() => setFrame({ float: null })}
              />

              {guiding ? (
                <SeatingGuide onClose={() => useCharis.getState().endSeating()} />
              ) : rehearsing !== null ? (
                <Rehearse
                  script={rehearsing}
                  onClose={() => setRehearsing(null)}
                  onNotes={(notes) => {
                    setRehearsing(null);
                    send(notes, { skill: "write" });
                  }}
                />
              ) : (
                <Conversation
                  turns={turns}
                  status={status}
                  pathname={pathname}
                  onAsk={(text, id) => send(text, { skill: id })}
                  onPick={pickSkill}
                  onRehearse={setRehearsing}
                  onGo={() => (docked ? undefined : hide())}
                />
              )}

              {rehearsing !== null || guiding ? null : (
                <Composer
                  ref={input}
                  draft={draft}
                  setDraft={setDraft}
                  picks={picks}
                  setPicks={setPicks}
                  skill={skill}
                  setSkill={setSkill}
                  mark={mark}
                  busy={busy}
                  voice={voice}
                  sent={turns.filter((turn) => turn.role === "user").map((turn) => turn.text)}
                  follow={status === "idle" && last?.role === "assistant" && !last.error ? reveal(nextIn(last.text) ?? "", last.names ?? {}) || null : null}
                  pathname={pathname}
                  onSend={() => send(draft, { picks, skill: skill ?? undefined })}
                  onStop={stop}
                />
              )}
            </motion.div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </>
  );
}

type Voice = ReturnType<typeof useVoice>;

/** The mark in the corner. Tap to open; press and hold to talk. */
/** What Charis can see needs doing, worked out here: no model, nothing sent. */
function useNoticed() {
  const doc = useKnotworkStore((s) => s.doc);
  const allow = useAllow();
  return useMemo(() => offers(doc).filter((offer) => !ON_REQUEST.has(offer.id) && mayDo(allow, offer.id)), [doc, allow]);
}

function Orb({ onOpen, voice }: { onOpen: () => void; voice: Voice }) {
  const held = useRef<number | null>(null);
  const noticed = useNoticed().length;
  const talking = useRef(false);
  return (
    <motion.button
      layoutId="charis"
      type="button"
      transition={SPRING}
      style={{ borderRadius: 18 }}
      aria-label={`Ask Charis (⌘J). Press and hold to talk.${noticed > 0 ? ` Charis noticed ${noticed} thing${noticed === 1 ? "" : "s"}.` : ""}`}
      title="Ask Charis · ⌘J · hold Space to talk"
      onPointerDown={() => {
        if (!voice.supported) return;
        held.current = window.setTimeout(() => {
          talking.current = true;
          onOpen();
          void voice.start();
        }, 350);
      }}
      onPointerUp={() => {
        if (held.current) window.clearTimeout(held.current);
        if (talking.current) {
          talking.current = false;
          voice.stop();
        }
      }}
      onClick={() => {
        if (!talking.current) onOpen();
      }}
      whileHover={{ y: -2, scale: 1.04 }}
      whileTap={{ scale: 0.94 }}
      className="group fixed right-5 bottom-5 z-50 grid size-14 place-items-center overflow-hidden bg-charcoal shadow-[0_10px_30px_-8px_rgb(28_25_23/0.55),0_0_0_1px_rgb(212_175_55/0.35)] sm:right-6 sm:bottom-6"
    >
      <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgb(212_175_55/0.28),transparent_65%)] opacity-0 transition group-hover:opacity-100" />
      <CharisMark tile state="idle" size={56} />
      {noticed > 0 ? (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-gold text-[0.6rem] font-semibold text-charcoal shadow-[0_0_10px_rgb(212_175_55/0.9)]"
        >
          {noticed}
        </motion.span>
      ) : null}
    </motion.button>
  );
}

const STATUS_WORDS: Record<string, string> = {
  listening: "Listening…",
  thinking: "Thinking…",
  streaming: "Answering…",
};

function Bar(props: {
  mark: MarkState;
  status: string;
  docked: boolean;
  tall: boolean;
  started: boolean;
  onPoint: () => void;
  onDock: () => void;
  onTall: () => void;
  onClear: () => void;
  onClose: () => void;
  /** Floating: drag the bar to move her. */
  onGrab?: (event: React.PointerEvent<HTMLDivElement>) => void;
  /** Back to the usual size and place. */
  onHome: () => void;
}) {
  const icon = "grid size-8 place-items-center rounded-full text-slate transition hover:bg-charcoal/5 hover:text-charcoal";
  return (
    <div
      className={`flex shrink-0 items-center gap-2.5 px-4 pt-3 pb-1 ${props.onGrab ? "sm:cursor-grab sm:active:cursor-grabbing" : ""}`}
      title={props.onGrab ? "Drag to move · double-click for the usual place" : undefined}
      onPointerDown={(event) => {
        // The buttons on the bar stay buttons; a phone keeps the sheet where it is.
        if (!props.onGrab || (event.target as HTMLElement).closest("button") || !window.matchMedia("(min-width: 640px)").matches) return;
        props.onGrab(event);
      }}
      onDoubleClick={(event) => {
        if (props.onGrab && !(event.target as HTMLElement).closest("button")) props.onHome();
      }}
    >
      <CharisMark state={props.mark} size={26} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="font-display text-[1.05rem] text-charcoal">Charis</div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={props.status}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            className="text-xs text-slate/80"
            aria-live="polite"
          >
            {STATUS_WORDS[props.status] ?? "Your wedding, in one conversation"}
          </motion.div>
        </AnimatePresence>
      </div>
      <button type="button" className={icon} onClick={props.onPoint} aria-label="Point at something to ask about it" title="Point at something to ask about it">
        <Crosshair size={15} />
      </button>
      {props.started ? (
        <button type="button" className={icon} onClick={props.onClear} aria-label="New conversation" title="New conversation">
          <RotateCcw size={15} />
        </button>
      ) : null}
      <button type="button" className={`${icon} sm:hidden`} onClick={props.onTall} aria-label={props.tall ? "Make smaller" : "Full screen"}>
        {props.tall ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
      </button>
      <button
        type="button"
        className={`${icon} hidden lg:grid`}
        onClick={props.onDock}
        aria-label={props.docked ? "Float over the page" : "Dock to the side"}
        title={props.docked ? "Float over the page" : "Dock to the side"}
      >
        {props.docked ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
      </button>
      <button type="button" className={icon} onClick={props.onClose} aria-label="Close Charis" title="Close · Esc">
        <X size={16} />
      </button>
    </div>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";
}

function Conversation({
  turns,
  status,
  pathname,
  onAsk,
  onPick,
  onRehearse,
  onGo,
}: {
  turns: Turn[];
  status: string;
  pathname: string;
  onAsk: (text: string, skill?: SkillId) => void;
  onPick: (skill: SkillId) => void;
  /** Open the speech coach, with the words to rehearse if there are some. */
  onRehearse: (script: string) => void;
  onGo: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const noticed = useNoticed();
  const [opened, setOpened] = useState<ActionId | null>(null);
  const allow = useAllow();
  const mayInterview = mayDo(allow, "seat-unseated");
  const skipInterview = () => {
    const { raw, doc: now, setSlices } = useKnotworkStore.getState();
    setSlices([briefWrite(raw, { ...readSeatingBrief(now), skipped: true })], { label: "Charis: skipped the seating questions" });
  };
  const doc = useKnotworkStore((s) => s.doc);
  const today = useMemo(() => brief(doc, todayIso()), [doc]);
  const last = turns.at(-1);
  useFollow(
    scroller,
    content,
    turns.length > 0,
    turns.filter((turn) => turn.role === "user").length,
  );

  if (turns.length === 0) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-4 [scrollbar-width:thin]">
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.15, duration: 0.45, ease: [0.22, 1, 0.36, 1] } }}
          className="font-display text-[1.7rem] leading-tight text-charcoal"
        >
          {greeting()} <span className="text-slate/70">{today.headline || "How can I help?"}</span>
        </motion.p>
        {doc.event.date === todayIso() ? <NowNext /> : null}
        <SinceLast />
        {today.moments.length > 0 ? (
          <ul className="mt-4 space-y-1.5">
            {today.moments.map((moment, i) => (
              <motion.li
                key={moment.text}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.2 + i * 0.08, duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
              >
                <button
                  type="button"
                  onClick={() => onAsk(moment.ask, moment.skill)}
                  className="group flex w-full items-center gap-3 rounded-2xl border border-charcoal/5 bg-white/50 px-3.5 py-2.5 text-left text-sm text-charcoal transition hover:border-gold/50 hover:bg-white"
                >
                  <span
                    aria-hidden
                    className={`grid size-6 shrink-0 place-items-center rounded-full ${moment.tone === "celebrate" ? "bg-gradient-to-br from-[#f6e7b0] to-gold" : "bg-stone"}`}
                  >
                    <span className={`size-1.5 rounded-full ${moment.tone === "celebrate" ? "bg-white" : "bg-gold"}`} />
                  </span>
                  <span className="min-w-0 flex-1">{moment.text}</span>
                  <span aria-hidden className="text-xs text-slate/60 transition group-hover:text-gold">Ask →</span>
                </button>
              </motion.li>
            ))}
          </ul>
        ) : null}
        {mayInterview && wantsInterview(doc) ? (
          <div className="mt-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => useCharis.getState().startSeating()}
              className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-gold/25 bg-white/50 px-3.5 py-2.5 text-left text-sm text-charcoal transition hover:border-gold/60 hover:bg-white"
            >
              <CharisMark state="idle" size={24} />
              <span className="min-w-0 flex-1">Seat my guests: I will walk you through it</span>
              <span aria-hidden className="text-xs text-slate/60 transition group-hover:text-gold">Start →</span>
            </button>
            <button type="button" onClick={skipInterview} className="shrink-0 text-xs text-slate underline underline-offset-2 hover:text-charcoal">
              Not now
            </button>
          </div>
        ) : null}
        {noticed.length > 0 ? (
          <ul className="mt-1.5 space-y-1.5">
            {noticed.slice(0, 3).map((offer) => (
              <li key={offer.id}>
                {opened === offer.id ? (
                  <ActionCard id={offer.id} />
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpened(offer.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-gold/25 bg-white/50 px-3.5 py-2.5 text-left text-sm text-charcoal transition hover:border-gold/60 hover:bg-white"
                  >
                    <CharisMark state="idle" size={24} />
                    <span className="min-w-0 flex-1">{offer.does}</span>
                    <span aria-hidden className="text-xs text-slate/60 transition group-hover:text-gold">Show me →</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {suggestionsFor(pathname).map((text, i) => (
            <motion.button
              key={text}
              type="button"
              onClick={() => onAsk(text)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.25 + i * 0.07, duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
              whileHover={{ y: -1 }}
              className="rounded-full border border-charcoal/10 bg-white/60 px-3.5 py-1.5 text-sm text-charcoal transition-colors hover:border-gold/60 hover:bg-white"
            >
              {text}
            </motion.button>
          ))}
        </div>
        <Remembered />
        {/* The skills are a / away in the box below: here to browse, folded. */}
        <details className="group mt-5">
          <summary className="cursor-pointer list-none text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase transition hover:text-charcoal">
            Skills · or type / <span aria-hidden className="inline-block transition group-open:rotate-90">›</span>
          </summary>
          <div className="mt-2">
            <SkillChips onPick={onPick} />
            <button
              type="button"
              onClick={() => onRehearse("")}
              className="mt-2 flex items-center gap-1.5 text-sm text-slate underline-offset-2 transition hover:text-charcoal hover:underline"
            >
              <Mic size={13} className="text-gold" aria-hidden /> Rehearse a speech out loud
            </button>
            <p className="mt-2 text-sm text-slate">Say “remember…” and I’ll keep it in mind for every question, for both of you.</p>
          </div>
        </details>
      </div>
    );
  }

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-4 [scrollbar-width:thin]">
      <div ref={content} className="space-y-5">
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <motion.div
              key={turn.id}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="ml-auto w-fit max-w-[85%] rounded-[1.25rem] rounded-br-md bg-charcoal px-4 py-2 text-[0.95rem] text-parchment"
            >
              {turn.about ? (
                <span className="mb-0.5 flex items-center gap-1 text-xs text-gold">
                  <Crosshair size={11} aria-hidden /> {turn.about}
                </span>
              ) : null}
              {turn.skill ? <span className="mr-1.5 text-xs text-gold">{SKILLS[turn.skill].label} ·</span> : null}
              {turn.text}
            </motion.div>
          ) : (
            <AssistantTurn key={turn.id} turn={turn} live={i === turns.length - 1 && status !== "idle"} onGo={onGo} onRehearse={onRehearse} onNext={(task) => onAsk(`Let's do "${task}"`, "do")} />
          ),
        )}
        {/* Each answer read out once it is whole, not word by word as it streams. */}
        <p className="sr-only" aria-live="polite">
          {status === "idle" && last?.role === "assistant" ? (last.error ?? answerText(last)) : ""}
        </p>
  </div>
    </div>
  );
}

/**
 * Her rules, kept: when an edit seats two guests she was asked to keep apart
 * at one table (or splits up two to keep together), she says so at once, with
 * the edit to undo. Worked out here on every change; no call to her.
 */
function RuleWatch() {
  const doc = useKnotworkStore((s) => s.doc);
  const last = useKnotworkStore((s) => s.past.at(-1));
  const now = useMemo(() => broken(doc), [doc]);
  const before = useRef<{ ids: Set<string>; last: HistoryEntry | undefined } | null>(null);
  const [told, setTold] = useState<Array<{ note: Note; where: string }>>([]);
  // The edit that broke the rule: Undo is offered while it is still the latest.
  const [entry, setEntry] = useState<HistoryEntry | null>(null);
  const canUndo = entry !== null && last === entry;
  useEffect(() => {
    const ids = new Set(now.map(({ note }) => note.id));
    // Only an edit breaks a rule: a wedding opened as it was is not news.
    const edited = before.current !== null && newEdit(before.current.last, last);
    const fresh = edited ? now.filter(({ note }) => !before.current!.ids.has(note.id)) : [];
    if (fresh.length > 0) setEntry(last ?? null);
    setTold((shown) => [...shown.filter(({ note }) => ids.has(note.id)), ...fresh]);
    before.current = { ids, last };
  }, [now, last]);

  return (
    <AnimatePresence>
      {told.length > 0 ? (
        <motion.div
          key="rule"
          role="status"
          initial={{ opacity: 0, y: -12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          transition={SPRING}
          className="fixed top-[calc(var(--shell-header-h,3.5rem)+0.75rem)] left-1/2 z-[60] w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 rounded-[1.35rem] border border-gold/50 bg-parchment/95 p-3.5 shadow-[0_16px_40px_-12px_rgb(212_175_55/0.6)] backdrop-blur-xl"
        >
          <div className="flex items-start gap-3">
            <CharisMark state="idle" size={26} />
            <div className="min-w-0 flex-1 text-sm text-charcoal">
              <p>
                You asked me to remember: <span className="font-display">“{told[0]!.note.text}”</span>
              </p>
              <p className="mt-0.5 text-slate">{told[0]!.where}</p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  disabled={!canUndo}
                  title={canUndo ? undefined : "Something else has changed since; use Undo in the header"}
                  onClick={() => useKnotworkStore.getState().undo()}
                  className="rounded-full bg-charcoal px-3.5 py-1.5 text-xs text-parchment transition hover:bg-slate disabled:opacity-40"
                >
                  Undo that move
                </button>
                <button type="button" onClick={() => setTold([])} className="rounded-full px-3 py-1.5 text-xs text-slate transition hover:bg-stone hover:text-charcoal">
                  Leave it
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}


/**
 * Whether the latest entry on the undo history is a new edit rather than an undo. Its length is no
 * guide: it stops growing at its limit, and a quick repeat folds into the entry before.
 */
export function newEdit(was: { at: number } | undefined, last: { at: number } | undefined): boolean {
  return last !== undefined && last !== was && (was === undefined || last.at >= was.at);
}

/**
 * Point and ask: while pointing, a tap on a guest, table, task or job opens a
 * bubble beside it with questions about it, and "this" is what was tapped. The
 * page holds still meanwhile: a tap anywhere else, or Esc, stops pointing.
 */
function PointLayer({ onAsk }: { onAsk: (text: string, about: Pointed) => void }) {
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

/** An answer as the person reads it: names back, the tags for cards taken out. */
function answerText(turn: Turn, live = false): string {
  return reveal(unechoed(turn.text).replace(/\s*\[\[[^\]]*\]\]\s*/g, "\n").replace(/\s*\[\[[^\]]*$/, ""), turn.names ?? {}, live).trim();
}

function AssistantTurn({
  turn,
  live,
  onGo,
  onRehearse,
  onNext,
}: {
  turn: Turn;
  live: boolean;
  onGo: () => void;
  onRehearse: (script: string) => void;
  onNext: (task: string) => void;
}) {
  const doc = useKnotworkStore((s) => s.doc);
  const allow = useAllow();
  // `[[action:…]]` is Charis offering to do something: a card, never words.
  // A card only for what this person lets her change: an older answer, or a stray tag, offers nothing more.
  const found = offerIn(turn.text);
  const offer = found && mayDo(allow, found.id) ? found : null;
  // `[[ripple:N]]` is the app's own: the what-if card, to turn up and down.
  const rippled = /\[\[ripple:(-?\d+)\]\]/.exec(turn.text);
  const shown = showsIn(turn.text).length > 0;
  const text = answerText(turn, live);
  const steer = useMemo<Steer>(() => {
    const pins = offerIn(turn.text)?.pins ?? [];
    return {
      pins: pinsFor(doc, turn.ids ?? {}, pins),
      draft: text,
      // A plan's tasks, with anyone in them by name again.
      tasks: pins.map(([label, due]): [string, string] => [reveal(label, turn.names ?? {}), due]),
      // Moments for the Timeline: the time, then what happens, names back in.
      moments: pins.map(([time, label]): [string, string] => [time, reveal(label, turn.names ?? {})]),
      // Seating wishes: guest codes and zone labels back as ids.
      rules: briefRulesFrom(pins, turn.ids ?? {}, Object.values(readSeating(doc).zones), (text) => reveal(text, turn.names ?? {})),
      // A quote's figures; a supplier she named by code is that team's id again.
      quote: Object.fromEntries(pins.map(([key, value]) => [key, key === "supplier" ? (turn.ids?.[value] ?? reveal(value, turn.names ?? {})) : value])),
    };
  }, [doc, turn.ids, turn.names, turn.text, text]);

  if (turn.error) {
    return (
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-warn/20 bg-warn-soft/70 px-4 py-3 text-sm text-warn">
        {turn.error}
        {turn.fix ? (
          <Link href={turn.fix.href} className="ml-2 font-semibold underline underline-offset-2">
            {turn.fix.label}
          </Link>
        ) : null}
      </motion.div>
    );
  }

  if (!turn.text) {
    return (
      <div className="flex items-start gap-3 text-sm text-slate/80" aria-busy>
        <CharisMark state="thinking" size={30} />
        <div className="pt-1">
          {turn.steps?.length ? <Steps steps={turn.steps} /> : <span className="animate-pulse">Thinking about your wedding…</span>}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      aria-busy={live}
      className="text-[0.95rem] leading-relaxed text-charcoal/90"
    >
      <AnswerText text={text} />
      {live ? (
        <span aria-hidden className={styles.caret} />
      ) : (
        <>
          {/* `[[show:…]]`: a part of the wedding drawn here, with names; it says more than the cards. */}
          {shown ? <Shows text={turn.text} onGo={onGo} /> : null}
          {offer ? (
            <ActionCard id={offer.id} steer={steer} turn={turn.id} onNext={onNext} />
          ) : rippled ? (
            <RippleCard start={Number(rippled[1])} />
          ) : shown ? null : (
            <AnswerCards doc={doc} text={text} onGo={onGo} />
          )}
        </>
      )}
      {!live && turn.skill === "write" ? (
        <button
          type="button"
          onClick={() => onRehearse(text)}
          className="mt-2 flex items-center gap-1.5 rounded-full border border-gold/40 bg-white/70 px-3 py-1 text-xs text-charcoal transition hover:border-gold"
        >
          <Mic size={12} className="text-gold" aria-hidden /> Rehearse this out loud
        </button>
      ) : null}
      {!live && turn.sent ? (
        <details className="group mt-3 text-xs text-slate">
          <summary className="w-fit cursor-pointer list-none rounded-full px-2 py-0.5 text-slate/70 transition select-none hover:bg-stone hover:text-charcoal">
            <span className="group-open:hidden">What Charis saw</span>
            <span className="hidden group-open:inline">Hide what Charis saw</span>
          </summary>
          <p className="mt-2">
            This, and nothing else, left your device for this answer. People are codes; names are swapped back here.
            {turn.skill ? ` ${SKILLS[turn.skill].label} answered${turn.steps?.length ? `: ${turn.steps.join(", ").toLowerCase()}` : ""}.` : ""}
          </p>
          <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-charcoal p-3 font-mono text-[0.68rem] leading-relaxed text-parchment/90 [scrollbar-width:thin]">
            {JSON.stringify(turn.sent, null, 2)}
          </pre>
        </details>
      ) : null}
    </motion.div>
  );
}

function Composer({
  ref,
  draft,
  setDraft,
  picks,
  setPicks,
  skill,
  setSkill,
  mark,
  busy,
  voice,
  sent,
  follow,
  pathname,
  onSend,
  onStop,
}: {
  ref: React.Ref<HTMLTextAreaElement>;
  draft: string;
  setDraft: (text: string) => void;
  picks: Record<string, string | null>;
  setPicks: (picks: Record<string, string | null>) => void;
  skill: SkillId | null;
  setSkill: (skill: SkillId | null) => void;
  mark: MarkState;
  busy: boolean;
  voice: Voice;
  /** What was sent in this conversation, oldest first. */
  sent: string[];
  /** What she suggested after her last answer, names back in. */
  follow: string | null;
  pathname: string;
  onSend: () => void;
  onStop: () => void;
}) {
  const slash = slashMatches(draft);
  const ready = draft.trim().length > 0 && slash.length === 0;
  // How far back through `sent` the box is showing (0: what is being typed), and what was being typed.
  const [back, setBack] = useState(0);
  const [typing, setTyping] = useState("");
  if (sent.length === 0 && (back !== 0 || typing !== "")) {
    setBack(0);
    setTyping("");
  }
  // The greyed-out next message; → takes it. Not while walking back, or while a skill is being chosen.
  const ghost = back === 0 && !skill && slash.length === 0 && !draft.includes("\n") ? nextMessage(draft, sent, pathname, follow) : null;
  const submit = () => {
    setBack(0);
    onSend();
  };
  const show = (text: string) => {
    setDraft(text);
    // The box grows with the message put into it.
    requestAnimationFrame(() => {
      const box = document.querySelector<HTMLTextAreaElement>("textarea[aria-label='Ask Charis']");
      if (box) {
        box.style.height = "auto";
        box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
        box.setSelectionRange(text.length, text.length);
      }
    });
  };
  const recall = (next: number) => {
    if (next < 0 || next > sent.length) return;
    const text = next === 0 ? typing : sent[sent.length - next];
    if (text === undefined) return;
    setBack(next);
    show(text);
  };
  const pick = (id: SkillId) => {
    setSkill(id);
    setDraft("");
  };
  return (
    <div className="shrink-0 p-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
      {voice.listening ? null : <SlashMenu matches={slash} onPick={pick} />}
      {voice.listening || slash.length > 0 ? null : <WhoSheReads draft={draft} picks={picks} setPicks={setPicks} />}
      <div className="flex items-end gap-2 rounded-[1.4rem] border border-charcoal/10 bg-white/80 p-1.5 pl-3 shadow-[inset_0_1px_2px_rgb(28_25_23/0.04)] transition focus-within:border-gold/60 focus-within:shadow-[0_0_0_4px_rgb(212_175_55/0.12)]">
        <div className="mb-1.5 shrink-0">
          <CharisMark state={mark} level={voice.level} size={24} />
        </div>
        {skill ? <SkillPill skill={skill} onClear={() => setSkill(null)} /> : null}
        {voice.listening ? (
          <p className="min-h-[2.25rem] flex-1 self-center py-1.5 text-[0.95rem] text-charcoal" aria-live="polite">
            {voice.transcript || <span className="text-slate/60">Listening… let go to send</span>}
          </p>
        ) : (
          <div className="relative min-h-[2.25rem] flex-1">
          {ghost ? (
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words py-2 text-[0.95rem]">
              <span className="invisible">{draft}</span>
              <span className="text-slate/45">{ghost.slice(draft.length)}</span>
            </div>
          ) : null}
          <textarea
            ref={ref}
            rows={1}
            value={draft}
            placeholder={ghost ? "" : skill ? SKILLS[skill].placeholder : "Ask about your wedding… or / for a skill"}
            aria-label="Ask Charis"
            onChange={(event) => {
              setBack(0);
              setDraft(event.target.value);
              event.target.style.height = "auto";
              event.target.style.height = `${Math.min(event.target.scrollHeight, 140)}px`;
            }}
            onKeyDown={(event) => {
              if ((event.key === "Enter" || event.key === "Tab") && slash.length > 0) {
                event.preventDefault();
                pick(slash[0]!);
              } else if (event.key === "Backspace" && draft === "" && skill) {
                setSkill(null);
              } else if (event.key === "ArrowRight" && ghost && event.currentTarget.selectionStart === draft.length && event.currentTarget.selectionEnd === draft.length) {
                event.preventDefault();
                show(ghost);
              } else if (event.key === "ArrowUp" && !event.shiftKey && back >= 0 && back < sent.length && event.currentTarget.selectionEnd === 0) {
                // Only from the very start of the box, so a long message can still be walked through with the arrows.
                event.preventDefault();
                if (back === 0) setTyping(draft);
                recall(walk(sent, back, "up"));
              } else if (event.key === "ArrowDown" && !event.shiftKey && back > 0 && back <= sent.length && event.currentTarget.selectionStart === draft.length) {
                event.preventDefault();
                recall(walk(sent, back, "down"));
              } else if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (ready && !busy) submit();
              }
            }}
            className="relative max-h-36 min-h-[2.25rem] w-full resize-none bg-transparent py-2 text-[0.95rem] text-charcoal outline-none placeholder:text-slate/55 focus-visible:outline-none!"
          />
          </div>
        )}
        {voice.supported ? (
          <button
            type="button"
            onClick={() => (voice.listening ? voice.stop() : void voice.start())}
            // While she answers, a spoken question would have nowhere to go.
            disabled={busy && !voice.listening}
            aria-label={voice.listening ? "Stop listening" : "Talk to Charis"}
            title="Talk · or hold Space"
            className={`grid size-9 shrink-0 place-items-center rounded-full transition disabled:opacity-40 ${voice.listening ? "bg-gold text-charcoal" : "text-slate hover:bg-charcoal/5 hover:text-charcoal"}`}
          >
            <Mic size={17} />
          </button>
        ) : null}
        {busy ? (
          <button type="button" onClick={onStop} aria-label="Stop" className="grid size-9 shrink-0 place-items-center rounded-full bg-charcoal text-parchment transition hover:bg-slate">
            <Square size={13} fill="currentColor" />
          </button>
        ) : (
          <motion.button
            type="button"
            onClick={submit}
            disabled={!ready}
            aria-label="Send"
            animate={{ scale: ready ? 1 : 0.9, opacity: ready ? 1 : 0.4 }}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-gold text-charcoal shadow-[0_4px_14px_-4px_rgb(212_175_55/0.8)] disabled:shadow-none"
          >
            <ArrowUp size={17} strokeWidth={2.4} />
          </motion.button>
        )}
      </div>
      <p className="mt-1.5 hidden text-center text-[0.7rem] text-slate/60 sm:block">
        Names stay on this device. Charis sees codes, never contact details.
      </p>
    </div>
  );
}
