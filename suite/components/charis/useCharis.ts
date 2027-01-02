import { useNewSeating } from "@/lib/seating/useNewSeating";
import { useHelperLinks } from "@/lib/helpers/links";
import type { Knotwork } from "@jfrusher/knotwork";
import { create } from "zustand";
import { assistantContext, reveal } from "@/lib/assistant/context";
import { within } from "@/lib/assistant/allow";
import { currentAllow } from "@/lib/assistant/useAllow";
import { currentOwnKey } from "@/lib/assistant/useOwnKey";
import { redact, type Matcher } from "@/lib/assistant/mentions";
import { withoutContacts } from "@/lib/assistant/guard";
import { eachEvent } from "@/lib/assistant/events";
import { SHEET_MESSAGE_CHARS, venueFacts } from "@/lib/assistant/sheet";
import { venuePageSchema, type VenuePage } from "@/lib/venues/page";
import type { SkillId } from "@/lib/assistant/skills";
import { aboutOf, aboutQuestion, type Pointed } from "@/lib/assistant/point";
import { offerIn, type Step } from "@/lib/assistant/actions";
import { siteChangesFrom, siteChangesTold, type SiteChange } from "@/lib/assistant/site";
import { stylesIn, stylesTold, type StyleOffer } from "@/lib/assistant/style";
import { readStyle, type Style } from "@/lib/style/style";
import { useKnotworkStore, type HistoryEntry } from "@/lib/store/useKnotworkStore";
import { useWeddings } from "@/lib/store/weddings";
import { reportError } from "@/lib/sentry/report";

/**
 * Charis's state: whether she is open, where, and the conversation.
 *
 * Module state, so the conversation follows you from page to page and is gone
 * on reload — nothing about it is stored.
 */
export interface Turn {
  id: number;
  role: "user" | "assistant";
  /** The person's words as typed; Charis's as she sent them, people still as codes. */
  text: string;
  /** The person's words as they went to her, people as codes: who they picked stays picked. */
  coded?: string;
  /** Code to name, for revealing this answer. */
  names?: Record<string, string>;
  /** Code to id, for the people an offer names. */
  ids?: Record<string, string>;
  /** Why this answer did not arrive, in words for the person. */
  error?: string;
  /** Where the error can be put right. */
  fix?: { label: string; href: string };
  /** Exactly what went to the server for this answer, to show the person. */
  sent?: unknown;
  /** The skill: the one the person picked, on their question; the one that answered, on hers. */
  skill?: SkillId;
  /** What she did on the way to this answer, as she did it. */
  steps?: string[];
  /** Said and answered on this device, such as something to remember: never sent as history. */
  aside?: boolean;
  /** What the person pointed at, as they see it: "this" in their question. */
  about?: string;
  /** The colours of the style she was asked about: a style she offers may keep them, and she is not told what they are. */
  colours?: Style["colours"];
  /** What they did with her offer, by pressing its button: "Added 2 tasks to the checklist: …". */
  did?: string;
  /** The undo step that change made, if it made one: while it is still in the history, the change stands. */
  didStep?: HistoryEntry;
}

export interface AskOptions {
  /** For a name the person chose a guest for: folded name to code (null: not a guest). */
  picks?: Record<string, string | null>;
  /** The skill the person picked, if they did. */
  skill?: SkillId;
  /** What they pointed at: "this" in the question. */
  about?: Pointed;
  /** Asked from a box of its own, which shows the answer: her panel stays as it is. */
  inPlace?: boolean;
}

export type Status = "idle" | "thinking" | "streaming";

interface CharisState {
  /** Set by the mounted assistant: only then do the ⌘K row and shortcuts offer her. */
  available: boolean;
  /** The person asking runs a venue: she reads their venue page, never a wedding. */
  venue: boolean;
  /** While who is asking is still being found out: a question waits for it. */
  settling: Promise<void> | null;
  open: boolean;
  docked: boolean;
  status: Status;
  turns: Turn[];
  /** For each card on show, table id to the ids of the guests it would seat there: lit on the floor plan. */
  preview: Record<string, Record<string, string[]> | undefined>; // card → table id → the guests it would seat there
  setPreview: (card: string, lit: Record<string, string[]> | null) => void;
  /** What they have done with an answer's website changes, kept when a phone closes her to look at them. */
  site: SiteOffer | null;
  setSite: (turn: number, patch: Partial<Omit<SiteOffer, "turn">>) => void;
  /** Pointing at something in the page to ask about it. */
  pointing: boolean;
  point: (on: boolean) => void;
  /** Guests Charis has just seated, to the order they land in on the floor plan. */
  landed: Record<string, number>;
  setLanded: (landed: Record<string, number>) => void;
  /** An offer's button pressed (or undone: null), told to the answer it came with. */
  pressed: (turn: number, did: string | null, step?: HistoryEntry) => void;
  show: () => void;
  hide: () => void;
  setDocked: (docked: boolean) => void;
  /** The guided seating flow is on show. Starting it opens her and docks her to the side, so the floor plan stays in view. */
  guide: boolean;
  startSeating: () => void;
  endSeating: () => void;
  ask: (text: string, doc: Knotwork, raw: unknown, page: string, options?: AskOptions) => Promise<void>;
  /** An exchange answered here, without her: the person's words and the reply. */
  aside: (said: string, reply: string) => void;
  stop: () => void;
}

interface SiteOffer {
  turn: number;
  /** The steps they unticked. */
  left: Step[];
  /** Drawn on the website's page. */
  shown: boolean;
  /** Put in, or turned down. */
  settled: boolean;
}

export const siteOffer = (site: SiteOffer | null, turn: number): SiteOffer => (site?.turn === turn ? site : { turn, left: [], shown: true, settled: false });

/** The website changes in one of her answers, names back in, or null. */
export function siteChangesIn(turn: Turn): SiteChange[] | null {
  const offer = turn.role === "assistant" ? offerIn(turn.text) : null;
  return offer?.id === "edit-site" ? siteChangesFrom(offer.pins, (words) => reveal(words, turn.names ?? {})) : null;
}

/** The styles in one of her answers, names back in. */
export const stylesOffered = (turn: Turn): StyleOffer[] => stylesIn(turn.text, turn.colours, (words) => reveal(words, turn.names ?? {}));

let nextId = 1;
let inFlight: AbortController | null = null;

/** Whether the wedding open here is a client's: the person is its planner or their assistant. */
function planning(): boolean {
  const open = useKnotworkStore.getState().weddingId;
  return useWeddings.getState().weddings?.some((w) => w.weddingId === open && w.role !== "partner") ?? false;
}

export const useCharis = create<CharisState>()((set, get) => ({
  available: false,
  venue: false,
  settling: null,
  open: false,
  docked: false,
  status: "idle",
  turns: [],
  preview: {},
  site: null,
  setSite: (turn, patch) => set({ site: { ...siteOffer(get().site, turn), ...patch } }),
  landed: {},
  pointing: false,
  point: (pointing) => set({ pointing }),
  setLanded: (landed) => set({ landed }),
  pressed: (turn, did, step) => set({ turns: get().turns.map((t) => (t.id === turn ? { ...t, did: did ?? undefined, didStep: did ? step : undefined } : t)) }),
  setPreview: (card, lit) => set({ preview: { ...get().preview, [card]: lit ?? undefined } }),
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
  setDocked: (docked) => set({ docked }),
  guide: false,
  startSeating: () => set({ open: true, docked: true, guide: true }),
  endSeating: () => set({ guide: false }),

  aside: (said, reply) =>
    set({
      open: true,
      turns: [...get().turns, { id: nextId++, role: "user", text: said, aside: true }, { id: nextId++, role: "assistant", text: reply, aside: true }],
    }),

  stop: () => {
    inFlight?.abort();
    inFlight = null;
    set({ status: "idle" });
  },

  ask: async (text, doc, raw, page, { picks = {}, skill, about, inPlace } = {}) => {
    const question = text.trim();
    if (!question) return;
    if (get().settling) await get().settling;
    if (get().status === "thinking" || get().status === "streaming") return;

    if (get().venue) {
      const past = get().turns.filter((turn) => !turn.error && !turn.aside);
      const asked: Turn = { id: nextId++, role: "user", text: question };
      const answer: Turn = { id: nextId++, role: "assistant", text: "" };
      set({ open: true, status: "thinking", turns: [...get().turns, asked, answer] });
      await hear(answer, async (signal) => {
        const messages = lastFew([...past, asked].map((turn) => ({ role: turn.role, content: withoutContacts(turn.text).slice(0, SHEET_MESSAGE_CHARS) }))).slice(-7);
        const sent = { who: "venue", facts: venueFacts(await ownVenuePage(signal)), messages };
        set({ turns: get().turns.map((turn) => (turn.id === answer.id ? { ...turn, sent } : turn)) });
        return fetch("/api/assistant/sheet", {
          method: "POST",
          signal,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...sent, ownKey: currentOwnKey() ?? undefined }),
        });
      });
      return;
    }

    // Names come out here, in the browser: the question as well as the wedding.
    // Photos ticked off on a helper's link are not in the wedding, so they are handed over here.
    const context = assistantContext(doc, raw, undefined, undefined, new Set(Object.keys(useHelperLinks.getState().ticks)));
    const past = recoded(get().turns, context.names, context.ids);
    const pointed = about ? aboutOf(doc, context, about) : null;
    // Contact details come out here, in the browser, whatever the question: a pasted quote is full of them.
    const plain = redact(withoutContacts(question), context.people, picks, recentCodes(past));
    const coded = pointed ? aboutQuestion(pointed, plain) : plain;
    const history = [...past, { id: nextId++, role: "user" as const, text: question, coded, skill, about: pointed?.shown, names: context.names, ids: context.ids }];
    const all = history
      .map((turn) => ({
        role: turn.role,
        // Her cards are the app's; to her, only her words.
        content: turn.role === "user" ? (turn.coded ?? redact(turn.text, context.people)) : herTurn(standing(turn, useKnotworkStore.getState().past), context.people),
      }))
      .filter((message) => message.content);
    const kept = lastFew(all);
    // Only what this person lets her see, and offer, in Settings.
    const sent = { wedding: within(context.wedding, currentAllow()), page, skill, planner: planning(), richer: useNewSeating.getState().on, messages: withEarlier(kept, all.slice(0, all.length - kept.length)) };
    const answer: Turn = { id: nextId++, role: "assistant", text: "", names: context.names, ids: context.ids, sent, colours: readStyle(doc.style)?.colours };
    set({ open: inPlace ? get().open : true, status: "thinking", turns: [...get().turns, history.at(-1)!, answer] });

    await hear(answer, (signal) =>
      fetch("/api/assistant", {
        method: "POST",
        signal,
        headers: { "content-type": "application/json" },
        // The key goes beside what is shown as sent, never inside it.
        body: JSON.stringify({ ...sent, ownKey: currentOwnKey() ?? undefined }),
      }),
    );
  },
}));

/** One question sent, and her answer written into `answer` as it arrives. */
async function hear(answer: Turn, send: (signal: AbortSignal) => Promise<Response>): Promise<void> {
  const { getState: get, setState: set } = useCharis;
  const update = (patch: Partial<Turn>) => set({ turns: get().turns.map((turn) => (turn.id === answer.id ? { ...turn, ...patch } : turn)) });

  const controller = new AbortController();
  inFlight = controller;
  try {
    const response = await send(controller.signal);
    if (!response.ok || !response.body) {
      const { error, signIn } = (await response.json().catch(() => ({}))) as { error?: string; signIn?: boolean };
      update({
        error: error ?? "Charis could not answer just now.",
        fix: signIn ? { label: "Sign in", href: "/login" } : undefined,
      });
      return;
    }

    // What she is doing, which skill, her words, or why she stopped.
    let reply = "";
    let failed = false;
    const steps: string[] = [];
    await eachEvent(response, (event) => {
      if ("text" in event) {
        reply += event.text;
        update({ text: reply });
        if (get().status !== "streaming") set({ status: "streaming" });
      } else if ("step" in event) {
        steps.push(event.step);
        update({ steps: [...steps] });
      } else if ("skill" in event) {
        update({ skill: event.skill });
      } else {
        failed = true;
        update({ error: event.error });
      }
    });
    if (!failed && !reply.trim()) update({ error: "Charis had nothing to say to that. Try asking another way." });
  } catch (error) {
    if ((error as Error).name !== "AbortError") {
      reportError(error, "asking Charis");
      update({ error: "Charis could not be reached. Check your connection and try again." });
    } else if (!get().turns.find((turn) => turn.id === answer.id)?.text) {
      // Stopped before a word arrived: an empty answer would be sent back next time, and refused.
      set({ turns: get().turns.filter((turn) => turn.id !== answer.id) });
    }
  } finally {
    // A stopped request finishing late must not idle the one that replaced it.
    if (inFlight === controller) {
      inFlight = null;
      set({ status: "idle" });
    }
  }
}

/** This account's published venue page, or null where there is none yet. */
async function ownVenuePage(signal: AbortSignal): Promise<VenuePage | null> {
  const response = await fetch("/api/venues", { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`venue page: ${response.status}`);
  const { page } = (await response.json()) as { page: { content: unknown; hidden: boolean } | null };
  // Hidden is not published: nothing of it goes to her.
  return page && !page.hidden ? venuePageSchema.parse(page.content) : null;
}

/**
 * How much of the conversation goes with each question: the newest messages
 * that fit, the question itself always. Enough to follow the thread; past it,
 * a long chat would spend a minute's tokens on every question.
 */
export const HISTORY_CHARS = 6000;
/** As many as /api/assistant takes. */
export const HISTORY_MESSAGES = 40;

export function lastFew<T extends { content: string }>(messages: T[]): T[] {
  const kept: T[] = [];
  let total = 0;
  for (const message of messages.filter((m) => m.content).reverse()) {
    if (kept.length === HISTORY_MESSAGES || (kept.length > 0 && total + message.content.length > HISTORY_CHARS)) break;
    kept.unshift(message);
    total += message.content.length;
  }
  return kept;
}

/** The most any one message to /api/assistant may hold. */
const MESSAGE_CHARS = 4000;

/**
 * What fell out of the history, in brief, with the question: their own words from then
 * (the first, where a session's aim usually is, and the latest) and what they pressed.
 * Only what they said and did, so nothing is made up and nothing more is asked of the model.
 */
export function withEarlier<T extends { role: string; content: string }>(kept: T[], dropped: T[]): T[] {
  const said = dropped.filter((m) => m.role === "user").map((m) => `“${m.content.length > 200 ? `${m.content.slice(0, 200)}…` : m.content}”`);
  const did = dropped.flatMap((m) => m.content.match(/\(They pressed it: [^\n]*\)/g) ?? []).map((line) => line.slice("(They pressed it: ".length, -1).replace(/\.$/, ""));
  if (said.length === 0 && did.length === 0) return kept;
  const shown = said.length > 4 ? [said[0]!, "…", ...said.slice(-3)] : said;
  const note = [
    "(Earlier in this conversation, before the messages above:",
    shown.length ? ` they said ${shown.join(" ")}` : "",
    did.length ? `${shown.length ? ";" : ""} they pressed: ${did.slice(-6).join("; ")}` : "",
    ")",
  ].join("");
  const question = kept.at(-1)!;
  const room = MESSAGE_CHARS - question.content.length - 2;
  if (room < 40) return kept;
  return [...kept.slice(0, -1), { ...question, content: `${question.content}\n\n${note.length > room ? `${note.slice(0, room - 2)}…)` : note}` }];
}

/**
 * The conversation in today's codes. Codes are numbered afresh each time, so once a
 * guest comes or goes, G1 in an old message may be someone else: each code is found
 * again by who it was then (by id, or for the couple and suppliers by name), and
 * someone since removed is said so. The chat carries on rather than starting again.
 */
export function recoded(turns: Turn[], names: Record<string, string>, ids: Record<string, string>): Turn[] {
  const codeOfId = new Map(Object.entries(ids).map(([code, id]) => [id, code]));
  const codeOfName = new Map<string, string | null>();
  for (const [code, name] of Object.entries(names)) codeOfName.set(name, codeOfName.has(name) ? null : code);
  return turns
    .filter((turn) => !turn.error && !turn.aside)
    .map((turn) => {
      if (!turn.names) return turn;
      const then = turn.names;
      const now = (code: string) => {
        if (!(code in then)) return code;
        const id = turn.ids?.[code];
        return (id ? codeOfId.get(id) : codeOfName.get(then[code]!)) ?? "someone no longer in the wedding";
      };
      const swap = (text: string) => text.replace(/\b[GPCS]\d+\b/g, now);
      return { ...turn, text: swap(turn.text), coded: turn.coded === undefined ? undefined : swap(turn.coded), names, ids };
    });
}

/** Her answer as it goes back to her: her cards are the app's, but a plan's tasks stay, in words, for "move the second one". */
export function herWords(text: string): string {
  return unechoed(text)
    .replace(/\s*\[\[(?:action|show|next|ripple|style):[^\]]*\]\]/g, (tag) => {
      if (tag.includes("[[style:")) return `\n(Styles offered, as colours, lettering, layout: ${stylesTold(tag)}.)`;
      const offer = offerIn(tag);
      if (offer?.id === "add-tasks") return `\n(The tasks offered: ${offer.pins.map(([task, due]) => `${task} by ${due}`).join("; ")}.)`;
      if (offer?.id === "tick-tasks") return `\n(Offered to tick off: ${offer.pins.map(([task]) => task).join("; ")}.)`;
      if (offer?.id === "edit-site") return `\n(Website changes offered: ${siteChangesTold(siteChangesFrom(offer.pins, (words) => words))}.)`;
      return "";
    })
    .trim();
}

/** The app's notes on her past answers (above) are hers to read, not to write: one she copies into an answer comes out. */
export function unechoed(text: string): string {
  return text.replace(/^[ \t]*\((?:The tasks offered|Offered to tick off|Website changes offered|Styles offered|They pressed it|Earlier in this conversation)\b[^\n]*\)\.?[ \t]*$/gm, "");
}

/**
 * What they pressed, only while it stands: undone from anywhere (the card, the header,
 * the keyboard), its step leaves the history and she is no longer told it was done.
 * shortcut: a redo makes a new step, so a change undone then redone goes untold; track redo if that matters.
 */
export function standing(turn: Turn, past: HistoryEntry[]): Turn {
  return turn.didStep && !past.includes(turn.didStep) ? { ...turn, did: undefined, didStep: undefined } : turn;
}

/** Her answer as it goes back to her, with what they did with its offer, people as codes. */
export function herTurn(turn: Turn, people: Matcher): string {
  return herWords(turn.text) + (turn.did ? `\n(They pressed it: ${redact(turn.did, people)}.)` : "");
}

/** The people Charis named in her last answer: who "her" or a shared first name most likely means. */
export function recentCodes(turns: Turn[]): Set<string> {
  const last = turns.findLast((turn) => turn.role === "assistant" && !turn.error);
  return new Set(last?.text.match(/\b[GPCS]\d+\b/g) ?? []);
}
