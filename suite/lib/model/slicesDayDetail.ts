/**
 * The readers for what happens around the day itself: photo shots, the cast,
 * the ceremony, the boxes and the bar. Split from `slices.ts`, which re-exports
 * everything here, so callers still import from `./slices`.
 */
import type { Knotwork } from "@jfrusher/knotwork";
import { newMoment } from "@/lib/ceremony/moments";
import { BAR_KINDS, BAR_LINES, BRINGS, CAST_ROLES, CEREMONY_KINDS, CROWDS, FIGURES, MIXED_PARTS, MOMENT_KINDS, POURS, SETUP_ITEM_KINDS, SHOPS, WORDS_LAYOUTS } from "./types";
import type {
  GuestCopy,
  WordsLayout,
  CeremonyKind,
  Moment,
  MomentKind,
  Song,
  Bar,
  BarKind,
  BarLine,
  Crowd,
  Figure,
  LineChoice,
  Mix,
  MixedPart,
  Shop,
  Cast,
  CastRole,
  Box,
  BoxItem,
  Boxes,
  CastSlice,
  Ceremony,
  WalkGroup,
  CustomRole,
  Shot,
  ShotMember,
  ShotSection,
  Shots,
  SetupItem,
  TableSetup,
  TableSetups,
} from "./types";
import { bool, cached, isRecord, list, num, str } from "./sliceCoerce";

// shots -----------------------------------------------------------------------

const CAST_ROLE_SET = new Set<CastRole>(CAST_ROLES);

/**
 * The roles as they were stored before they were named after the partners.
 * Partner `a` was "bride" and `b` "groom" — the order they were listed in, not
 * a claim about either of them. Read as their new names; `reconcileLoadedDocument`
 * writes the result back.
 */
const LEGACY_ROLES: Record<string, CastRole> = {
  bride: "a",
  groom: "b",
  "brides-mother": "a-mother",
  "brides-father": "a-father",
  "grooms-mother": "b-mother",
  "grooms-father": "b-father",
  "bridal-party": "a-party",
  groomsmen: "b-party",
};
const LEGACY_KEY_FOR = Object.fromEntries(
  Object.entries(LEGACY_ROLES).map(([legacy, role]) => [role, legacy]),
) as Record<CastRole, string>;

/** True when the stored shots still use the roles' old names. */
export function hasLegacyShots(source: unknown): boolean {
  if (!isRecord(source)) return false;
  const cast = source["cast"];
  if (isRecord(cast) && Object.keys(cast).some((key) => key in LEGACY_ROLES)) return true;
  const sections = Array.isArray(source["sections"]) ? source["sections"] : [];
  return sections.some(
    (section) =>
      isRecord(section) &&
      Array.isArray(section["shots"]) &&
      section["shots"].some(
        (shot) =>
          isRecord(shot) &&
          Array.isArray(shot["members"]) &&
          shot["members"].some(
            (member) => isRecord(member) && member["kind"] === "role" && typeof member["ref"] === "string" && member["ref"] in LEGACY_ROLES,
          ),
      ),
  );
}

export function emptyCast(): Cast {
  const cast = {} as Cast;
  for (const role of CAST_ROLES) cast[role] = [];
  return cast;
}

function readRoles(raw: unknown): Cast {
  const cast = emptyCast();
  if (!isRecord(raw)) return cast;
  for (const role of CAST_ROLES) {
    cast[role] = list(raw[role] ?? raw[LEGACY_KEY_FOR[role]], (id) => (typeof id === "string" ? id : null));
  }
  return cast;
}

function readMember(raw: unknown): ShotMember | null {
  if (!isRecord(raw)) return null;
  const kind = raw["kind"];
  const ref = raw["ref"];
  switch (kind) {
    case "guest":
    case "family":
    case "group":
    case "customRole":
    case "text":
      return typeof ref === "string" ? { kind, ref } : null;
    case "role": {
      const role = typeof ref === "string" ? (LEGACY_ROLES[ref] ?? ref) : null;
      return role !== null && CAST_ROLE_SET.has(role as CastRole) ? { kind: "role", ref: role as CastRole } : null;
    }
    default:
      return null;
  }
}

function readCustomRole(raw: unknown): CustomRole | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  return {
    id: raw["id"],
    name: str(raw["name"], "New role"),
    guestIds: list(raw["guestIds"], (id) => (typeof id === "string" ? id : null)),
  };
}

function readShot(raw: unknown): Shot | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  return {
    id: raw["id"],
    label: str(raw["label"]),
    members: list(raw["members"], readMember),
    notes: str(raw["notes"]),
  };
}

function readSection(raw: unknown): ShotSection | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  return {
    id: raw["id"],
    name: str(raw["name"], "Section"),
    shots: list(raw["shots"], readShot),
  };
}

export function readShots(doc: Knotwork): Shots {
  return cached(doc, "shots", () => {
    const raw: Record<string, unknown> = isRecord((doc as Record<string, unknown>)["shots"])
      ? ((doc as Record<string, unknown>)["shots"] as Record<string, unknown>)
      : {};
    return { sections: list(raw["sections"], readSection) };
  });
}

// cast ------------------------------------------------------------------------

const holdsOwnCast = (own: unknown): own is Record<string, unknown> =>
  isRecord(own) && ("roles" in own || "customRoles" in own);
const holdsOldCast = (shots: unknown): shots is Record<string, unknown> =>
  isRecord(shots) && ("cast" in shots || "customRoles" in shots);

/**
 * True when the cast is still inside `shots`, where it lived before two tools
 * shared it. `reconcileLoadedDocument` moves it to its own slice.
 */
export function hasLegacyCast(raw: unknown): boolean {
  return isRecord(raw) && !holdsOwnCast(raw["cast"]) && holdsOldCast(raw["shots"]);
}

export function emptyCastSlice(): CastSlice {
  return { roles: emptyCast(), customRoles: [] };
}

/**
 * Who is who: the `cast` slice, or — in a document written before it had a
 * slice of its own — the cast still inside `shots`, old role names and all.
 *
 * Read from either, rather than only after the load-time pass has moved it,
 * because the planner's Weddings page runs What is left over stored documents
 * on the server, and a wedding nobody has opened since must not read as having
 * no cast.
 */
export function readCast(doc: Knotwork): CastSlice {
  return cached(doc, "cast", () => {
    const record = doc as Record<string, unknown>;
    const own = record["cast"];
    const shots = record["shots"];
    const source = holdsOwnCast(own)
      ? { roles: own["roles"], customRoles: own["customRoles"] }
      : holdsOldCast(shots)
        ? { roles: shots["cast"], customRoles: shots["customRoles"] }
        : {};
    return { roles: readRoles(source.roles), customRoles: list(source.customRoles, readCustomRole) };
  });
}

// ceremony --------------------------------------------------------------------

const seconds = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

function readSong(raw: unknown): Song | null {
  if (!isRecord(raw)) return null;
  return {
    title: str(raw["title"]),
    artist: str(raw["artist"]),
    playedBy: str(raw["playedBy"]),
    startSec: seconds(raw["startSec"]),
    endSec: seconds(raw["endSec"]),
    arrangement: str(raw["arrangement"]),
    lyrics: str(raw["lyrics"]),
  };
}

/** A song of that title alone: what a group's music was before it was a song. */
const songTitled = (title: string): Song => ({ title, artist: "", playedBy: "", startSec: null, endSec: null, arrangement: "", lyrics: "" });

function readWalkGroup(raw: unknown): WalkGroup | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  const formation = raw["formation"];
  const side = raw["side"];
  // Older ceremonies kept a group's music as words; it is the title of its song now.
  const music = str(raw["music"]).trim();
  return {
    id: raw["id"],
    label: str(raw["label"]),
    members: list(raw["members"], readMember),
    formation: formation === "pairs" || formation === "threes" ? formation : "single",
    side: side === "a" || side === "b" || side === "both" ? side : "",
    song: "song" in raw ? readSong(raw["song"]) : music ? songTitled(music) : null,
    cue: str(raw["cue"]),
  };
}

function readMoment(raw: unknown): Moment | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  const minutes = raw["minutes"];
  return {
    id: raw["id"],
    kind: MOMENT_KINDS.includes(raw["kind"] as MomentKind) ? (raw["kind"] as MomentKind) : "other",
    title: str(raw["title"]),
    members: list(raw["members"], readMember),
    minutes: typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 0 ? minutes : null,
    cue: str(raw["cue"]),
    song: readSong(raw["song"]),
    author: str(raw["author"]),
    words: str(raw["words"]),
    layout: WORDS_LAYOUTS.includes(raw["layout"] as WordsLayout) ? (raw["layout"] as WordsLayout) : "poem",
    guestNote: str(raw["guestNote"]),
    // One `print` once said both; it still means both until either is changed.
    printWords: bool(raw["printWords"], bool(raw["print"], false)),
    printLyrics: bool(raw["printLyrics"], bool(raw["print"], false)),
    approved: bool(raw["approved"], false),
    notes: str(raw["notes"]),
  };
}

/** The id of the moment an older ceremony's processional is read into: fixed, so every read agrees. */
export const PROCESSIONAL_MOMENT_ID = "moment-processional";

export function emptyCeremony(): Ceremony {
  return { kind: "civil", blockId: null, officiant: "", witnesses: [], notes: "", order: [], processional: [], guestCopy: readGuestCopy(undefined) };
}

function readGuestCopy(raw: unknown): GuestCopy {
  const copy = isRecord(raw) ? raw : {};
  return {
    processionalMusic: bool(copy["processionalMusic"], true),
    welcome: str(copy["welcome"]),
    weddingParty: bool(copy["weddingParty"], false),
    dayBlockIds: Array.isArray(copy["dayBlockIds"]) ? copy["dayBlockIds"].filter((id): id is string => typeof id === "string") : [],
    thanks: str(copy["thanks"]),
    onGuestLink: bool(copy["onGuestLink"], false),
  };
}

/**
 * The ceremony as planned. A ceremony stored before it had an order of service
 * is read with one holding its processional, so nothing already planned
 * disappears from the order or the prints; the first change stores it so.
 */
export function readCeremony(doc: Knotwork): Ceremony {
  return cached(doc, "ceremony", () => {
    const raw = (doc as Record<string, unknown>)["ceremony"];
    if (!isRecord(raw)) return emptyCeremony();
    const processional = list(raw["processional"], readWalkGroup);
    const order =
      "order" in raw
        ? list(raw["order"], readMoment)
        : processional.length > 0
          ? [{ ...newMoment("processional"), id: PROCESSIONAL_MOMENT_ID }]
          : [];
    return {
      kind: CEREMONY_KINDS.includes(raw["kind"] as CeremonyKind) ? (raw["kind"] as CeremonyKind) : "civil",
      blockId: typeof raw["blockId"] === "string" ? raw["blockId"] : null,
      officiant: str(raw["officiant"]),
      witnesses: list(raw["witnesses"], readMember),
      notes: str(raw["notes"]),
      order,
      processional,
      guestCopy: readGuestCopy(raw["guestCopy"]),
    };
  });
}

// boxes -----------------------------------------------------------------------

function readBoxItem(raw: unknown): BoxItem | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  return {
    id: raw["id"],
    label: str(raw["label"]),
    quantity: Math.max(1, Math.round(num(raw["quantity"], 1))),
    packed: bool(raw["packed"], false),
  };
}

function readBox(raw: unknown, index: number): Box | null {
  if (!isRecord(raw) || typeof raw["id"] !== "string") return null;
  return {
    id: raw["id"],
    number: num(raw["number"], index + 1),
    name: str(raw["name"]),
    items: list(raw["items"], readBoxItem),
    blockId: typeof raw["blockId"] === "string" ? raw["blockId"] : null,
    personIds: list(raw["personIds"], (id) => (typeof id === "string" ? id : null)),
    notes: str(raw["notes"]),
  };
}

export function emptyBoxes(): Boxes {
  return { boxes: [] };
}

export function readBoxes(doc: Knotwork): Boxes {
  return cached(doc, "boxes", () => {
    const raw = (doc as Record<string, unknown>)["boxes"];
    const stored = isRecord(raw) && Array.isArray(raw["boxes"]) ? raw["boxes"] : [];
    return { boxes: stored.map(readBox).filter((box): box is Box => box !== null) };
  });
}

// bar -------------------------------------------------------------------------

const amount = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

function readMix(raw: unknown): Mix | null {
  if (!isRecord(raw)) return null;
  const mix = {} as Mix;
  for (const pour of POURS) mix[pour] = amount(raw[pour]) ?? 0;
  return mix;
}

function readLineChoice(raw: unknown): LineChoice | null {
  if (!isRecord(raw)) return null;
  const choice: LineChoice = {};
  const price = amount(raw["price"]);
  const have = amount(raw["have"]);
  if (price !== null) choice.price = price;
  if (have !== null && have > 0) choice.have = have;
  if (SHOPS.includes(raw["shop"] as Shop)) choice.shop = raw["shop"] as Shop;
  return Object.keys(choice).length > 0 ? choice : null;
}

export function emptyBar(): Bar {
  return { kind: "full", crowd: "usual", people: null, figures: {}, mix: {}, lines: {}, wholeCases: true, spans: {} };
}

/** The bar as the couple left it: only their choices, each checked; the rest is the defaults'. */
export function readBar(doc: Knotwork): Bar {
  return cached(doc, "bar", () => {
    const raw = (doc as Record<string, unknown>)["bar"];
    if (!isRecord(raw)) return emptyBar();
    const figures: Partial<Record<Figure, number>> = {};
    const storedFigures = isRecord(raw["figures"]) ? raw["figures"] : {};
    for (const figure of FIGURES) {
      const value = amount(storedFigures[figure]);
      if (value !== null) figures[figure] = value;
    }
    const mix: Partial<Record<MixedPart, Mix>> = {};
    const storedMix = isRecord(raw["mix"]) ? raw["mix"] : {};
    for (const part of MIXED_PARTS) {
      const read = readMix(storedMix[part]);
      if (read) mix[part] = read;
    }
    const lines: Partial<Record<BarLine, LineChoice>> = {};
    const storedLines = isRecord(raw["lines"]) ? raw["lines"] : {};
    for (const line of BAR_LINES) {
      const read = readLineChoice(storedLines[line]);
      if (read) lines[line] = read;
    }
    const spans: Bar["spans"] = {};
    const storedSpans = isRecord(raw["spans"]) ? raw["spans"] : {};
    for (const part of MIXED_PARTS) {
      const span = storedSpans[part];
      if (isRecord(span) && typeof span["from"] === "string" && typeof span["to"] === "string") spans[part] = { from: span["from"], to: span["to"] };
    }
    const people = amount(raw["people"]);
    return {
      kind: BAR_KINDS.includes(raw["kind"] as BarKind) ? (raw["kind"] as BarKind) : "full",
      crowd: CROWDS.includes(raw["crowd"] as Crowd) ? (raw["crowd"] as Crowd) : "usual",
      people: people === null ? null : Math.round(people),
      figures,
      mix,
      lines,
      wholeCases: bool(raw["wholeCases"], true),
      spans,
    };
  });
}

// table setups ----------------------------------------------------------------

/** Only a plain colour: it is drawn as written. */
const plainColour = (value: unknown): string => (/^#[0-9a-f]{6}$/i.test(str(value)) ? str(value) : "");

function coerceSetupItem(value: unknown): SetupItem | null {
  if (!isRecord(value)) return null;
  const id = str(value["id"]);
  const kind = SETUP_ITEM_KINDS.find((known) => known === value["kind"]) ?? "other";
  const width = num(value["width"], 0);
  const height = num(value["height"], 0);
  if (!id || width <= 0 || height <= 0) return null;
  return {
    id,
    kind,
    name: str(value["name"]),
    x: num(value["x"], 0),
    y: num(value["y"], 0),
    width,
    height,
    turn: num(value["turn"], 0),
    colour: plainColour(value["colour"]),
    brings: BRINGS.find((known) => known === value["brings"]) ?? "venue",
  };
}

function coerceSetup(value: unknown): TableSetup | null {
  if (!isRecord(value)) return null;
  const id = str(value["id"]);
  if (!id) return null;
  const cloth = plainColour(value["cloth"]);
  const from = isRecord(value["from"]) ? { token: str(value["from"]["token"]), venue: str(value["from"]["venue"]), name: str(value["from"]["name"]), taken: str(value["from"]["taken"]) } : null;
  return {
    id,
    // The token goes into an address, so only one shaped like ours is kept.
    ...(from && /^[0-9a-f]{32}$/.test(from.token) ? { from } : {}),
    ...(cloth ? { cloth } : {}),
    name: str(value["name"]),
    place: list(value["place"], coerceSetupItem),
    middle: list(value["middle"], coerceSetupItem),
    tableIds: list(value["tableIds"], (tableId) => str(tableId) || null),
  };
}

export function readTableSetups(doc: Knotwork): TableSetups {
  return cached(doc, "tableSetups", () => {
    const slice = doc.tableSetups as Record<string, unknown>;
    return { setups: list(slice["setups"], coerceSetup) };
  });
}
