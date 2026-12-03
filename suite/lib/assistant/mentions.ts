/**
 * Finding people in what someone types, however they write them.
 *
 * Full name, first name, surname, the name they go by; any case, with or
 * without accents, a hyphen or a space in a double-barrelled name, "the
 * Okafors", "Niamh's", a one-letter slip ("Zaynab") or a short form ("Barty"). Every one is
 * swapped for a code before anything leaves the browser, and the composer
 * shows each as a chip, so the person sees exactly who Charis will read.
 */

/** Someone who can be named, and the ways they are written down. */
export interface Named {
  code: string;
  full: string;
  first?: string;
  last?: string;
  knownAs?: string;
}

/** A person found in some text. Offsets are into the text as given. */
export interface Mention {
  start: number;
  end: number;
  /** The name as matched, folded: the same word written twice is one choice. */
  key: string;
  /** Everyone it could be. More than one: a name they share. */
  codes: string[];
  /** Written as a family: "the Okafors". Means all of them, never one. */
  plural: boolean;
  /** Not quite any name, but one letter from one. */
  guess: boolean;
}

export interface Matcher {
  find: (text: string) => Mention[];
}

/**
 * Names that are also everyday words: these count only capitalised, so Will
 * and Mr Hall go but "will" and "the hall" stay words.
 * shortcut: a fixed list; add to it as more are found.
 */
const WORDS = new Set([
  "will", "grace", "hope", "faith", "joy", "may", "june", "april", "august", "rose", "lily", "ivy", "holly",
  "iris", "dawn", "summer", "autumn", "pat", "mark", "bill", "frank", "ray", "rich", "guy", "chase", "max",
  "sunny", "honey", "cherry", "jack", "don", "rob", "sue", "bob", "art", "eve", "ruby", "pearl", "amber",
  "hall", "wood", "bell", "king", "young", "brown", "green", "white", "black", "long", "little", "hill",
  "lane", "park", "field", "rice", "cook", "baker", "best", "love", "day", "west", "north", "south", "fox",
  "table", "top", "head", "bride", "groom", "seat", "guest", "guests", "plus", "one", "all", "the", "and", "call",
]);

/** Lower case, accents off, hyphens as spaces: one character for one, so offsets still line up. */
export function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const plain = ch.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const one = plain.length === ch.length ? plain : ch;
    out += /^[-‐‑–]$/.test(one) ? " " : one;
  }
  return out;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function matcher(people: Named[]): Matcher {
  const keys = new Map<string, { codes: string[]; word: boolean; single: boolean; first: boolean }>();
  const add = (written: string | undefined, code: string, single: boolean, first = false) => {
    const key = fold(written ?? "").trim().replace(/\s+/g, " ");
    if (key.length < 2) return;
    const entry = keys.get(key) ?? { codes: [], word: single && WORDS.has(key), single, first };
    entry.first ||= first;
    if (!entry.codes.includes(code)) entry.codes.push(code);
    keys.set(key, entry);
  };
  for (const person of people) {
    add(person.full, person.code, false);
    add(person.knownAs, person.code, !person.knownAs?.includes(" "));
    add(person.first, person.code, true, true);
    add(person.last, person.code, !person.last?.includes(" "));
  }
  if (keys.size === 0) return { find: () => [] };

  const alternatives = [...keys.keys()].sort((a, b) => b.length - a.length).map((key) => escape(key).replace(/ /g, "\\s+"));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${alternatives.join("|")})((?:e?s)?)(?![\\p{L}\\p{N}])`, "gu");
  // For slips: single names long enough that one letter off is still clearly them.
  const near = [...keys].filter(([key, entry]) => entry.single && !entry.word && key.length >= 5);

  return {
    find(text) {
      const folded = fold(text);
      const found: Mention[] = [];
      for (const match of folded.matchAll(pattern)) {
        const key = match[1]!.replace(/\s+/g, " ");
        const entry = keys.get(key)!;
        const start = match.index;
        if (entry.word && !/^\p{Lu}/u.test(text.slice(start))) continue;
        found.push({ start, end: start + match[0].length, key, codes: entry.codes, plural: match[2] !== "", guess: false });
      }
      for (const word of text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}\p{Ll}{3,}(?![\p{L}\p{N}])/gu)) {
        const start = word.index;
        if (found.some((m) => start < m.end && m.start < start + word[0].length)) continue;
        const typed = fold(word[0]);
        if (WORDS.has(typed)) continue;
        // A slip ("Zaynab"), or a short form of a first name ("Barty", "Tobi").
        const short = typed.replace(/(ie|y)$/, "");
        const close = near.filter(
          ([key, entry]) => oneApart(typed, key) || (entry.first && short.length >= 3 && key.length > short.length + 1 && key.startsWith(short)),
        );
        if (close.length === 0) continue;
        const codes = [...new Set(close.flatMap(([, entry]) => entry.codes))];
        found.push({ start, end: start + word[0].length, key: typed, codes, plural: false, guess: true });
      }
      return found.sort((a, b) => a.start - b.start);
    },
  };
}

/** One letter added, dropped, changed, or two swapped. */
function oneApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, y: string) => x.slice(i + 1) === y;
  if (a.length === b.length) return rest(a, b.slice(i + 1)) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? rest(a, b.slice(i)) : rest(b, a.slice(i));
}

/**
 * Who a mention means: what the person picked, else the one of them Charis
 * just spoke about, else all of them, for the model to choose between.
 * `null`: the person said it is not one of the guests.
 */
export function chosen(mention: Mention, picks: Record<string, string | null>, recent: Set<string>): string[] | null {
  if (mention.key in picks) {
    const pick = picks[mention.key]!;
    return pick === null ? null : [pick];
  }
  if (mention.plural || mention.codes.length === 1) return mention.codes;
  const spoken = mention.codes.filter((code) => recent.has(code));
  return spoken.length === 1 ? spoken : mention.codes;
}

/** `text` with everyone in it as codes. */
export function redact(text: string, find: Matcher, picks: Record<string, string | null> = {}, recent = new Set<string>()): string {
  let out = text;
  for (const mention of find.find(text).reverse()) {
    const codes = chosen(mention, picks, recent);
    if (codes) out = out.slice(0, mention.start) + codes.join(" or ") + out.slice(mention.end);
  }
  return out;
}
