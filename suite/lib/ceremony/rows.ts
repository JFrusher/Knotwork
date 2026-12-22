import { say, wordsOf } from "@/lib/words/words";
import type { Event as WeddingEvent } from "@jfrusher/knotwork";
import { formatClock } from "@/lib/minutes";
import { coming, resolveMembers } from "@/lib/cast/resolve";
import { coupleTitle, sideLabel } from "@/lib/model/partners";
import type { Place } from "@/lib/model/slices";
import type { CastSlice, Ceremony, Formation, Guest, MomentKind, Seating, WalkGroup, WordsLayout } from "@/lib/model/types";
import { startTimes } from "./checks";
import { songName, songPlaying } from "./music";

export const FORMATION_WORDS: Record<Formation, string> = {
  single: "One at a time",
  pairs: "In pairs",
  threes: "In threes",
};

/** One group as it is read out or printed: the page and the email are made from these, so they agree. */
export interface ProcessionalRow {
  number: number;
  label: string;
  /** The people walking, by name; empty for a group of words alone. */
  people: string[];
  /** "In pairs, to Alex’s side". */
  how: string;
  /** The piece starting as they walk, "Canon in D — Pachelbel", or "". */
  music: string;
  /** How it is played: "String quartet, from 0:45". */
  playing: string;
  cue: string;
  trouble: boolean;
}

export function processionalRows(
  processional: WalkGroup[],
  guests: Record<string, Guest>,
  seating: Seating,
  cast: CastSlice,
  event: Pick<WeddingEvent, "partners">,
): ProcessionalRow[] {
  return processional.map((group, index) => {
    const resolved = resolveMembers(group, guests, seating, cast.roles, cast.customRoles, event);
    const side = sideLabel(group.side, event);
    const people = coming(resolved.people).map((person) => person.name);
    return {
      number: index + 1,
      label: resolved.label,
      // Words standing in for somebody — "The officiant" — are the label already.
      people: people.join(", ") === resolved.label ? [] : people,
      // "to Alex’s side", "to both sides": a name keeps its capital.
      how: side ? `${FORMATION_WORDS[group.formation]}, to ${group.side === "both" ? "both sides" : side}` : FORMATION_WORDS[group.formation],
      music: group.song ? songName(group.song) : "",
      playing: group.song ? songPlaying(group.song) : "",
      cue: group.cue.trim(),
      trouble: resolved.problems.length > 0,
    };
  });
}

/** The processional as plain text, to paste into an email to the wedding party. */
export function processionalText(rows: ProcessionalRow[], event: Pick<WeddingEvent, "partners">): string {
  const title = coupleTitle(event.partners);
  const lines = [title ? `The processional — ${title}` : "The processional", ""];
  for (const row of rows) {
    lines.push(`${row.number}. ${row.label}`);
    if (row.people.length > 0) lines.push(`   ${row.people.join(", ")}`);
    lines.push(`   ${row.how}.`);
    const music = [row.music && `Music: ${row.music}${row.playing ? ` (${row.playing})` : ""}.`, row.cue && `${row.cue}.`].filter(Boolean).join(" ");
    if (music) lines.push(`   ${music}`);
  }
  return lines.join("\n");
}

/** One moment of the order of service as it is printed or read out: every page and the email are made from these. */
export interface OrderRow {
  number: number;
  kind: MomentKind;
  /** "14:03", "Before" for music as guests arrive, or "" with no part of the day chosen. */
  time: string;
  title: string;
  /** Whose words: "William Shakespeare". */
  author: string;
  /** For the guests: "Please stand". */
  guestNote: string;
  /** Who leads it, by name. */
  people: string[];
  minutes: number | null;
  cue: string;
  music: string;
  playing: string;
  words: string;
  layout: WordsLayout;
  lyrics: string;
  printWords: boolean;
  printLyrics: boolean;
  notes: string;
  trouble: boolean;
  /** The processional's groups, for the moment it happens. */
  groups: ProcessionalRow[];
}

export function orderRows(
  ceremony: Ceremony,
  guests: Record<string, Guest>,
  seating: Seating,
  cast: CastSlice,
  event: Pick<WeddingEvent, "partners">,
  place: Place | null,
): OrderRow[] {
  const times = startTimes(ceremony.order, place?.startMin ?? 0);
  const groups = processionalRows(ceremony.processional, guests, seating, cast, event);
  return ceremony.order.map((moment, index) => {
    const resolved = resolveMembers({ label: moment.title, members: moment.members }, guests, seating, cast.roles, cast.customRoles, event);
    const at = times[index] ?? null;
    return {
      number: index + 1,
      kind: moment.kind,
      time: at === null ? "Before" : place ? formatClock(at) : "",
      title: moment.title.trim() || "A moment",
      author: moment.author.trim(),
      guestNote: moment.guestNote.trim(),
      people: moment.members.length > 0 ? coming(resolved.people).map((person) => person.name) : [],
      minutes: moment.minutes,
      cue: moment.cue.trim(),
      music: moment.song ? songName(moment.song) : "",
      playing: moment.song ? songPlaying(moment.song) : "",
      words: moment.words.trim(),
      layout: moment.layout,
      lyrics: moment.song?.lyrics.trim() ?? "",
      printWords: moment.printWords,
      printLyrics: moment.printLyrics,
      notes: moment.notes.trim(),
      trouble: moment.members.length > 0 && resolved.problems.length > 0,
      groups: moment.kind === "processional" ? groups : [],
    };
  });
}

/** The order of service as plain text, for the officiant or the wedding party. */
export function orderText(rows: OrderRow[], event: Pick<WeddingEvent, "partners" | "words">): string {
  const title = coupleTitle(event.partners);
  const heading = say("The order of service", wordsOf(event));
  const lines = [title ? `${heading} — ${title}` : heading, ""];
  for (const row of rows) {
    lines.push(`${row.time ? `${row.time}  ` : ""}${row.number}. ${titled(row)}${row.minutes ? ` (${row.minutes} min)` : ""}`);
    if (row.people.length > 0) lines.push(`   ${row.people.join(", ")}`);
    if (row.cue) lines.push(`   Cue: ${row.cue}`);
    if (row.music) lines.push(`   Music: ${row.music}${row.playing ? ` (${row.playing})` : ""}`);
    for (const group of row.groups) {
      lines.push(`   ${group.number}) ${group.label}${group.people.length > 0 ? ` — ${group.people.join(", ")}` : ""}, ${group.how.toLowerCase()}`);
      if (group.music || group.cue) lines.push(`      ${[group.music && `Music: ${group.music}`, group.cue].filter(Boolean).join(". ")}`);
    }
    if (row.notes) lines.push(`   Note: ${row.notes}`);
  }
  return lines.join("\n");
}

/** "Sonnet 116 — William Shakespeare": a part as the officiant's pages name it. */
export function titled(row: Pick<OrderRow, "title" | "author">): string {
  return row.author ? `${row.title} — ${row.author}` : row.title;
}
