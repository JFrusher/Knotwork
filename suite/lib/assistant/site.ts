import type { Knotwork } from "@jfrusher/knotwork";
import { z } from "zod";
import { KINDS, LOOKS, LOOK_NAMES, SECTION_IDS, addItem, dropItem, patchItem, patchSection, placeSection, readLook, readSections, webLink, withLook, type Look, type Section, type SectionId } from "@/lib/site/site";
import { siteStyle } from "@/lib/style/style";
import { dayItems } from "@/lib/site/view";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import type { ActionPlan, Step } from "./actions";
import { contactDetails, withoutContacts } from "./guard";
import { fold } from "./mentions";
import type { Schema } from "./provider";

/**
 * Charis on the couple's website: what she is told of it, the changes she may
 * draft, the checks on them, and what they do to the `site` slice.
 *
 * Her words here are for guests, so the checks are stricter than anywhere else:
 * a figure or a name in them must already be in the wedding or in what the
 * couple wrote, and nobody but the couple may be named.
 */

// ── What she is told ─────────────────────────────────────────────────────────

export const siteSentSchema = z.object({
  look: z.string(),
  sections: z.array(
    z.looseObject({
      id: z.string(),
      on: z.boolean(),
      heading: z.string(),
      text: z.string().optional(),
      entries: z.array(z.object({ id: z.string(), title: z.string(), text: z.string() })).optional(),
    }),
  ),
  /** Only the parts of the day guests are shown. */
  day: z.array(z.object({ time: z.string(), what: z.string(), where: z.string() })),
  /** Whether this person lets her change it, in Settings. */
  mayChange: z.boolean(),
});
export type SiteSent = z.infer<typeof siteSentSchema>;

/** The website for the model: people as codes, contact details out, links only as there or not. */
export function siteSent(doc: Knotwork, clean: (text: string) => string): SiteSent {
  const words = (text: string) => clean(withoutContacts(text));
  return {
    look: siteStyle(doc) ? "our style" : readLook(doc.site),
    sections: readSections(doc.site).map((section) => {
      const kind = KINDS[section.id];
      return {
        id: section.id,
        on: section.on,
        heading: words(section.heading) || kind.heading,
        ...(kind.text ? { text: words(section.text) } : {}),
        ...(kind.link ? { link: webLink(section.link) ? "set" : "none yet" } : {}),
        ...(kind.address ? { address: section.address.trim() ? "set" : "none yet" } : {}),
        ...(kind.layout ? { layout: section.layout } : {}),
        // Who to ask is names and numbers: only how many.
        ...(section.id === "ask" ? { people: section.items.length } : {}),
        ...(kind.items && section.id !== "ask" ? { entries: section.items.filter((item) => item.id).map(({ id, title, text }) => ({ id, title: words(title), text: words(text) })) } : {}),
      };
    }),
    day: dayItems(doc, true).map(({ time, title, text }) => ({ time, what: words(title), where: words(text) })),
    mayChange: true,
  };
}

// ── What she may draft ───────────────────────────────────────────────────────

const DOES = ["add", "remove", "move", "words", "entry", "layout", "look"] as const;
const LAYOUTS = ["full", "times"] as const;

const changeSchema = z.object({
  do: z.enum(DOES),
  /** "" for a change of look. */
  section: z.enum([...SECTION_IDS, ""]),
  /** An entry's id; "" for a new one, or for the section itself. */
  entry: z.string(),
  heading: z.string(),
  text: z.string(),
  /** For a move, the section it goes after or "first"; for a layout or a look, which. */
  to: z.string(),
});
export type SiteChange = z.infer<typeof changeSchema>;

export interface SiteDraft {
  say: string;
  changes: SiteChange[];
}

export const SITE: Schema = {
  name: "website",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "changes"],
    properties: {
      say: { type: "string" },
      changes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["do", "section", "entry", "heading", "text", "to"],
          properties: {
            do: { type: "string", enum: [...DOES] },
            section: { type: "string", enum: [...SECTION_IDS, ""] },
            entry: { type: "string" },
            heading: { type: "string" },
            text: { type: "string" },
            to: { type: "string" },
          },
        },
      },
    },
  },
};

// ── The checks ───────────────────────────────────────────────────────────────

const isOneOf = (list: readonly string[], value: string) => list.includes(value);

const MAX_CHANGES = 12;
const MAX_HEADING = 60;
const MAX_TEXT = 600;
const CODE = /\b[GPCS]\d+\b/g;

/** What a draft for the website is checked against. */
export interface SiteFacts {
  site: SiteSent;
  /** The couple's own codes: the only people the site may name. */
  couple: string[];
  /** The wedding's date, or "" if not set. */
  date: string;
  /** Every word a fact may come from: what the couple wrote, the venue, the site and the guests' day. */
  said: string[];
}

/** The words already on the site and the day beside it, for `said`. */
export const siteWords = (site: SiteSent): string[] => [
  ...site.sections.flatMap((s) => [s.heading, s.text ?? "", ...(s.entries ?? []).flatMap((entry) => [entry.title, entry.text])]),
  ...site.day.flatMap((part) => [part.time, part.what, part.where]),
];

/** What is wrong with each change, by its place in the list; with the list as a whole, under -1; and with what she says of it, under -2. None at all is fine: then she only talks. */
export function siteProblems(draft: SiteDraft, facts: SiteFacts): Map<number, string> {
  const problems = new Map<number, string>();
  if (draft.changes.length > MAX_CHANGES) problems.set(-1, `There are ${draft.changes.length} changes: give at most ${MAX_CHANGES}.`);
  // Nothing is on the site until they press the button, and "we" is the couple, not her.
  if (/\b(?:we|i)(?:['’]ve| have)\b|\blet us know\b/i.test(draft.say)) problems.set(-2, "`say` speaks as if it were done, or as the couple: say to them, as Charis, what is ready to look at or what you need to know.");
  const added = new Set(draft.changes.flatMap((change) => (change.do === "add" ? [change.section] : [])));
  const known = knownFrom(facts);
  draft.changes.forEach((change, i) => {
    // Not every provider keeps to the schema it is given.
    const why = !changeSchema.safeParse(change).success ? "it does not fit the shape asked for." : shapeProblem(change, facts, added) ?? (change.do === "words" || change.do === "entry" ? wordsProblem(change, facts, known) : null);
    if (why) problems.set(i, `Change ${i + 1}: ${why}`);
  });
  return problems;
}

function shapeProblem(change: SiteChange, { site }: SiteFacts, added: ReadonlySet<string>): string | null {
  const { do: does, section: id, entry, heading, text, to } = change;
  if (does === "look") return isOneOf(LOOKS, to) ? null : `\`to\` must be one of ${LOOKS.join(", ")}.`;
  if (id === "" || !(id in KINDS)) return "`section` is not a section of the site.";
  const kind = KINDS[id];
  const now = site.sections.find((s) => s.id === id);
  if (does === "add") return heading.trim() || text.trim() ? "an `add` holds no words: give them in a `words` or `entry` change after it." : null;
  if (does === "remove" && !entry) return id === "reply" ? "the reply form always stays on the site." : null;
  if (does !== "remove" && !now?.on && !added.has(id)) return `"${id}" is off the site: add it too, or leave it.`;
  if (does === "move") return to === "first" || (isOneOf(SECTION_IDS, to) && to !== id) ? null : '`to` must be "first" or the id of another section, to go after it.';
  if (does === "layout") return kind.layout && isOneOf(LAYOUTS, to) ? null : "only `day` has a layout, and `to` must be full or times.";
  if (does === "words") {
    if (!heading.trim() && !text.trim()) return "it has no words.";
    return text.trim() && !kind.text ? `"${id}" has no text of its own${kind.items && id !== "ask" ? ": use `entry`" : ""}.` : null;
  }
  if (id === "ask") return "only the couple can fill in who to ask, as it holds a name and a number: say so in `say`.";
  if (!kind.items) return `"${id}" has no entries.`;
  if (entry && !now?.entries?.some((e) => e.id === entry)) return `"${entry}" is not an entry of "${id}".`;
  return does === "entry" && !heading.trim() && !text.trim() ? "it has no words." : null;
}

/** What a place is, with no name: a gap for the couple to notice, on a page for guests. */
const UNNAMED = /^(?:(?:a|an|the|our|your|nice|local|nearby)\s+)*(?:hotel|inn|pub|b&b|guest ?house|accommodation|place to stay)(?:\s+(?:name|near\b.*|nearby|tbc))?$/i;

function wordsProblem({ do: does, section, heading, text }: SiteChange, facts: SiteFacts, known: Known): string | null {
  if (heading.length > MAX_HEADING) return `the heading is ${heading.length} characters: at most ${MAX_HEADING}.`;
  if (text.length > MAX_TEXT) return `the text is ${text.length} characters: at most ${MAX_TEXT}.`;
  const both = `${heading}\n${text}`;
  const contact = contactDetails(both);
  if (contact) return `it has ${contact} in it: take it out, the couple put those in themselves.`;
  if (/\(removed\)/i.test(both)) return 'it says "(removed)", which stands for a contact detail: leave it out.';
  if ((both.match(CODE) ?? []).some((code) => !facts.couple.includes(code))) return "it names someone. Guests read this: name nobody but the couple.";
  if (does === "entry" && section === "stay" && UNNAMED.test(heading.trim())) return `"${heading.trim()}" is a placeholder. Take this change out of \`changes\`, and the \`add\` for the section if nothing else goes in it (no \`remove\`), and ask them in \`say\` which place they mean.`;
  // A place to stay is called what it is called: even its first word must be known.
  const unknown = unknownIn(heading, known, does === "entry" && section === "stay") ?? unknownIn(text, known, false);
  return unknown ? `"${unknown}" is not in the wedding or in what they wrote. Take it out, and ask them in \`say\` if it matters.` : null;
}

interface Known {
  figures: ReadonlySet<string>;
  words: ReadonlySet<string>;
  /** The wedding's own date, however it is written out. */
  date: RegExp | null;
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const TENS = ["thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** "One of us" and "the two of us" are not figures. */
const WORD_FIGURES = new Map([...NUMBER_WORDS.slice(2).map((word, i) => [word, String(i + 2)] as const), ...TENS.map((word, i) => [word, String((i + 3) * 10)] as const)]);
/** Capitals that are nobody's name and no place, and the small words a place's name can begin with. */
const PLAIN = new Set(["rsvp", "wi", "fi", "wifi", "the", "at", "by", "near", "our", "an", "and"]);

/** The figures in some words, each with everything it could mean: "2:00" is two in the morning or the afternoon. */
function figuresIn(text: string): Array<{ as: string; means: string[] }> {
  const found: Array<{ as: string; means: string[] }> = [];
  const at = (hour: number, minute: number) => `t${(hour % 24) * 60 + minute}`;
  const rest = text
    .replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/gi, (as: string, h: string, m: string | undefined, half: string) => {
      found.push({ as, means: [at((Number(h) % 12) + (half.toLowerCase() === "pm" ? 12 : 0), Number(m ?? 0))] });
      return " ";
    })
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (as: string, h: string, m: string) => {
      const hour = Number(h);
      found.push({ as, means: hour <= 12 ? [at(hour % 12, Number(m)), at((hour % 12) + 12, Number(m))] : [at(hour, Number(m))] });
      return " ";
    });
  for (const [as] of rest.matchAll(/\d+(?:[.,]\d+)*/g)) {
    // "14.30" may be a time or a price.
    const clock = /^([01]?\d|2[0-3])\.([0-5]\d)$/.exec(as);
    const hour = Number(clock?.[1]);
    const figure = Number(as.replace(/,/g, ""));
    // "1.3.2027" is no number: it is only ever itself.
    found.push({ as, means: [Number.isNaN(figure) ? as : String(figure), ...(clock ? [at(hour, Number(clock[2])), ...(hour < 12 ? [at(hour + 12, Number(clock[2]))] : [])] : [])] });
  }
  for (const [as] of rest.replace(/\btwo of us\b/gi, " ").matchAll(/\p{L}+/gu)) {
    const figure = WORD_FIGURES.get(as.toLowerCase());
    if (figure) found.push({ as, means: [figure] });
  }
  return found;
}

function knownFrom({ said, date }: SiteFacts): Known {
  const figures = new Set<string>();
  const words = new Set<string>();
  // A person's code is not a figure: C2 is not two o'clock.
  for (const text of said.map((one) => one.replace(CODE, " "))) {
    for (const { means } of figuresIn(text)) {
      for (const one of means) {
        figures.add(one);
        // "Arrive by 1" is a time too, once she writes it as 1pm.
        const hour = Number(one);
        if (hour >= 1 && hour <= 12) figures.add(`t${(hour % 12) * 60}`).add(`t${(hour % 12) * 60 + 720}`);
      }
    }
    for (const [word] of fold(text).matchAll(/[\p{L}\p{N}]+/gu)) words.add(word);
  }
  if (!date) return { figures, words, date: null };
  const when = new Date(`${date}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) => when.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  const [day, month, year] = [`${when.getUTCDate()}(?:st|nd|rd|th)?`, part({ month: "long" }), when.getUTCFullYear()];
  words.add(fold(month)).add(fold(part({ weekday: "long" })));
  return { figures, words, date: new RegExp(`\\b(?:${day}(?: of)? ${month}|${month} ${day})(?:,? ${year})?\\b`, "gi") };
}

/**
 * The first figure or name in `text` that nothing known accounts for, or null.
 *
 * shortcut: a name is a capital inside a sentence, so one that begins a sentence
 * ("Claridge's is close"), a claim with no name or figure in it ("parking is
 * free") and a time made of a number they gave for something else get through; the couple read every word before it goes in.
 */
function unknownIn(text: string, known: Known, strict: boolean): string | null {
  const plain = text.replace(CODE, " ").replace(known.date ?? "", " ");
  const figure = figuresIn(plain).find(({ means }) => !means.some((one) => known.figures.has(one)));
  if (figure) return figure.as;
  for (const match of plain.matchAll(/\p{Lu}[\p{L}\p{M}]*/gu)) {
    const begins = /(?:^|[.!?:\n"“(])\s*$/.test(plain.slice(0, match.index));
    if (match[0].length < 2 || (begins && !strict)) continue;
    const word = fold(match[0]);
    if (!known.words.has(word) && !PLAIN.has(word)) return match[0];
  }
  return null;
}

// ── Her answer, and back ─────────────────────────────────────────────────────

/** Her words with no tags of their own, then the changes that check out as a card. */
export function siteReply(draft: SiteDraft, facts: SiteFacts): string {
  const problems = siteProblems(draft, facts);
  const checked = draft.changes.filter((_, i) => !problems.has(i)).slice(0, MAX_CHANGES);
  const good = checked.filter((change) => !alreadySo(change, draft, facts.site)).map((change) => (WORDED.has(change.do) ? change : { ...change, heading: "", text: "" }));
  const say = draft.say.replace(/\[\[|\]\]/g, " ").trim();
  const left = draft.changes.length - checked.length;
  // Her words were written about changes that did not check out: they would describe a card that is not there.
  if (good.length === 0 && left > 0) return "I don't have the facts I need for that yet, and I won't guess on a page your guests read. Tell me the names, times or details to use?";
  if (good.length === 0 && checked.length > 0) return "Your website is already like that, so there is nothing to change. What would you like to do next?";
  if (good.length === 0) return say || "What would you like to change on your website?";
  const note = left > 0 ? `\n\nI left out ${left === 1 ? "one change" : `${left} changes`} I could not check against your wedding. Tell me the details and I'll add ${left === 1 ? "it" : "them"}.` : "";
  return `${say}${note}\n[[action:edit-site${good.map((change) => `|${change.do}>${packed(change)}`).join("")}]]`;
}

/** The kinds of change that carry words. */
const WORDED: ReadonlySet<string> = new Set(["words", "entry"]);

/** A change that would change nothing: the card would have nothing to show for it. */
function alreadySo({ do: does, section: id, entry, heading, text, to }: SiteChange, draft: SiteDraft, site: SiteSent): boolean {
  if (does === "look") return site.look === to;
  const now = site.sections.find((s) => s.id === id);
  if (!now) return false;
  const same = (words: string, is: string) => !words.trim() || words.trim() === is;
  if (does === "add") return now.on;
  if (does === "remove") return !entry && !now.on;
  if (does === "layout") return now["layout"] === to;
  if (does === "words") return same(heading, now.heading) && same(text, now.text ?? "");
  if (does === "entry") return Boolean(now.entries?.some((e) => (entry ? e.id === entry && same(heading, e.title) && same(text, e.text) : e.title === heading.trim() && e.text === text.trim())));
  // Where it is now says nothing once the draft puts other sections on, off or elsewhere.
  if (draft.changes.filter((change) => ["add", "remove", "move"].includes(change.do) && !change.entry).length > 1) return false;
  const on = site.sections.flatMap((s) => (s.on ? [s.id] : []));
  return to === "first" ? on[0] === id : on.includes(to) && on[on.indexOf(to) + 1] === id;
}

/** A change as it travels in the tag: JSON, with the characters the tag is made of escaped, and a new line as one that does not end the event. */
const packed = (change: SiteChange): string =>
  JSON.stringify({ ...change, heading: change.heading.replace(/\n/g, "\u2028"), text: change.text.replace(/\n/g, "\u2028") }).replace(/[[\]|>]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** The inverse of `siteReply`'s tag, with the couple's names back in. */
export const siteChangesFrom = (pins: Array<[string, string]>, reveal: (text: string) => string): SiteChange[] =>
  pins.map(([, value]) => {
    const change = changeSchema.parse(JSON.parse(value));
    const words = (text: string) => reveal(text.replace(/\u2028/g, "\n"));
    return { ...change, heading: words(change.heading), text: words(change.text) };
  });

/** What she offered, in words, for "make that shorter": her cards are the app's. */
export const siteChangesTold = (changes: SiteChange[]): string =>
  changes
    .map(({ do: does, section, heading, text, to }) => [does, section, to, heading.trim(), text.trim().replace(/\s+/g, " ")].filter(Boolean).join(" "))
    .join("; ")
    .slice(0, 1200);

// ── What they do ─────────────────────────────────────────────────────────────

/** The `site` slice with her changes in it, bar those left out, and what each one is. Nothing is written: the preview draws this. */
export function siteWith(doc: Knotwork, changes: SiteChange[], leave: ReadonlySet<string>): { slice: Record<string, unknown>; steps: Array<Step & { section: SectionId | null }> } {
  let slice = (doc.site ?? {}) as Record<string, unknown>;
  const steps: Array<Step & { section: SectionId | null }> = [];
  const keyed = changes.map((change, i) => ({ change, key: `${i}:${change.do}` }));
  // A section comes on before anything is put in it.
  const order = [...keyed.filter(({ change }) => change.do === "add"), ...keyed.filter(({ change }) => change.do !== "add")];
  for (const { change, key } of order) {
    if (leave.has(key)) continue;
    const made = change.do === "look" ? withNewLook(slice, change.to as Look, siteStyle({ ...doc, site: slice }) !== null) : change.section === "" ? null : withChange(slice, change.section, change);
    if (!made) continue;
    slice = made.slice;
    steps.push({ key, section: change.section || null, ...made.step });
  }
  return { slice, steps };
}

type Made = { slice: Record<string, unknown>; step: Omit<Step, "key"> } | null;

const withNewLook = (slice: Record<string, unknown>, look: Look, styled: boolean): Made =>
  readLook(slice) === look && !styled ? null : { slice: withLook(slice, look), step: { name: "The design", to: LOOK_NAMES[look], why: "the whole site, with the same words" } };

/** One change to one section, or null where it is so already, or there is no longer anything to change. */
function withChange(slice: Record<string, unknown>, id: SectionId, change: SiteChange): Made {
  const kind = KINDS[id];
  const section = readSections(slice).find((s) => s.id === id)!;
  const heading = change.heading.trim();
  const text = change.text.trim();
  if (change.do === "add") return section.on ? null : { slice: patchSection(slice, id, { on: true }), step: { name: kind.heading, to: "On the site", why: "added" } };
  // Off the site, and not put back: words for it would go in unseen.
  if (!section.on) return null;
  const item = section.items.find((one) => one.id !== "" && one.id === change.entry);
  if (change.do === "remove") {
    if (!change.entry) return id === "reply" ? null : { slice: patchSection(slice, id, { on: false }), step: { name: kind.heading, to: "Off the site", why: "its words are kept, for if it comes back" } };
    return item ? { slice: dropItem(slice, id, item.at), step: { name: item.title || kind.heading, to: "Removed", why: item.text || `from ${kind.heading}` } } : null;
  }
  if (change.do === "move") {
    const after = change.to === "first" ? null : (change.to as SectionId);
    const next = placeSection(slice, id, after);
    const showing = (value: unknown) => readSections(value).filter((s) => s.on).map((s) => s.id).join();
    return showing(next) === showing(slice) ? null : { slice: next, step: { name: kind.heading, to: after ? `After ${KINDS[after].heading}` : "First", why: "moved" } };
  }
  if (change.do === "layout") {
    const layout = change.to as Section["layout"];
    return section.layout === layout ? null : { slice: patchSection(slice, id, { layout }), step: { name: kind.heading, to: layout === "times" ? "Times and names" : "With places", why: "how each part of the day is shown" } };
  }
  if (change.do === "words") {
    const patch = { ...(heading && heading !== section.heading ? { heading } : {}), ...(text && text !== section.text ? { text } : {}) };
    if (Object.keys(patch).length === 0) return null;
    return { slice: patchSection(slice, id, patch), step: { name: kind.heading, to: "New words", why: told(patch.heading, patch.text, `${patch.heading ? section.heading : ""}\n${patch.text ? section.text : ""}`) } };
  }
  const max = kind.items?.max ?? 0;
  if (change.entry) {
    if (!item || ((!heading || heading === item.title) && (!text || text === item.text))) return null;
    return { slice: patchItem(slice, id, item.at, { ...(heading ? { title: heading } : {}), ...(text ? { text } : {}) }), step: { name: item.title || kind.heading, to: "New words", why: told(heading, text, `${heading ? item.title : ""}\n${text ? item.text : ""}`) } };
  }
  // Put in already, by this very card or by hand.
  if (section.items.some((one) => one.title.trim() === heading && one.text.trim() === text)) return null;
  if (section.items.length >= max) return { slice, step: { name: heading || kind.heading, to: null, why: `${kind.heading} is full: it holds ${max}` } };
  const grown = addItem(slice, id);
  const at = readSections(grown).find((s) => s.id === id)!.items.at(-1)!.at;
  return { slice: patchItem(grown, id, at, { title: heading, text }), step: { name: heading || kind.heading, to: kind.heading, why: text || "added" } };
}

/** The new words, and a warning when the old ones held a contact detail she never saw. */
function told(heading: string | undefined, text: string | undefined, before: string): string {
  const lost = contactDetails(before);
  return [heading, text].filter(Boolean).join(": ") + (lost ? `\nYour words now have ${lost} in them, which this leaves out.` : "");
}

export function editSite(doc: Knotwork, changes: SiteChange[], leave: Set<string>): ActionPlan | null {
  const { slice, steps } = siteWith(doc, changes, leave);
  if (steps.length === 0) return null;
  const n = steps.filter((step) => step.to !== null).length;
  const count = n === 1 ? "1 change" : `${n} changes`;
  // Without its tool there would be no way back to what she made.
  const adding = hiddenToolIds(doc).has("website");
  const tool = adding ? ", and add Website to your tools" : "";
  return {
    id: "edit-site",
    kind: "write",
    title: `Make ${count} to your website${tool}`,
    verb: n === 1 ? "Make it" : `Make all ${n}`,
    done: `Made ${count} to your website`,
    steps,
    slices: (raw) => (adding ? [["site", slice], ["tools", withTool(raw, "website", true)]] : [["site", slice]]),
  };
}
