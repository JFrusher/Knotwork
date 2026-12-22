import type { Knotwork } from "@jfrusher/knotwork";
import { FACE_SCALE, LETTERING, type Part } from "@/lib/style/kit";
import { paletteOf, readStyle, type Style } from "@/lib/style/style";
import { fromGallery, GALLERY, type GalleryTemplate } from "../core/data/gallery";
import type { CardElement, Roles, Template } from "../core/types";
import { initialSuite, type CurrentLook, type Design } from "./design";
import { ROOM_COLUMNS } from "./fromRoom";
import { FIRST_DESIGN } from "./suite";
import { BOOKLET_COLUMNS } from "./weddingFacts";

/**
 * A piece in the couple's own style.
 *
 * The style itself is never written into a piece: it is filled in each time the
 * piece is read (`inStyle`), so a change of style, or its undo, reaches every
 * card at once and no card is edited. What a piece holds is the choice — its
 * own look kept aside, and which of its parts follow the style.
 */
type Worn = CurrentLook & Pick<Design, "booklet" | "currentLook">;

/** What a print of this piece was made in, or null when it was in a look of its own: a change of it makes a reprint not match. */
export const styleOnPaper = (piece: Pick<Design, "currentLook">, doc: Knotwork): Style | null => (piece.currentLook ? cardStyle(doc) : null);

/** The wedding's style, for cards: null until the couple save one. */
export const cardStyle = (doc: Knotwork): Style | null => readStyle(doc.style);

const designOfId = (id: string | null) => GALLERY.find((entry) => entry.id === id);
/** Whether a design has a style to take: not a running order for the kitchen. */
export const takesStyle = (entry: GalleryTemplate | undefined) => entry?.template.roles !== undefined;
/** Whether a piece can be put in Our style: it was made from a design that can. */
export const canWear = (piece: Pick<Design, "designId">) => takesStyle(designOfId(piece.designId));

// ── A part of an element, by its path ────────────────────────────────────────

type Values = Record<string, unknown>;
const valueAt = (from: object, path: string): unknown => path.split(".").reduce<unknown>((at, key) => (at as Values | undefined)?.[key], from);

function withValue<T extends object>(into: T, path: string, value: unknown): T {
  const [key, inner] = path.split(".") as [string, string?];
  return { ...into, [key]: inner ? { ...((into as Values)[key] as Values), [inner]: value } : value };
}

/** The font a size is the size of. */
const fontOf = (path: string) => path.replace("fontSizePt", "fontId");

/** `next` without the roles of whatever is not as it was: a change by hand wins over the style from then on. */
export function handChanged<T extends { roles?: Roles }>(before: T, next: T): T {
  if (!before.roles) return next;
  return { ...next, roles: Object.fromEntries(Object.entries(before.roles).filter(([path]) => valueAt(before, path) === valueAt(next, path))) };
}

// ── Into Our style, and back ─────────────────────────────────────────────────

/** What a box says, or draws from: the couple's words, not its look. */
const WORDS = ["template", "itemTemplate", "headingTemplate", "groupBy", "sortBy", "data", "bullet", "skipEmpty", "sourceField", "rules", "fallbackIconId"] as const;
const says = (el: CardElement) => JSON.stringify(WORDS.map((key) => (el as unknown as Values)[key]));

/** A design as this wedding's columns call things, with what each part is for. */
function drawnFrom(entry: GalleryTemplate, piece: Pick<Worn, "card" | "sheet">) {
  const made = fromGallery(entry, piece.card, piece.sheet, [...(entry.booklet ? BOOKLET_COLUMNS : ROOM_COLUMNS)]);
  return { ...made, elements: new Map(made.template.elements.map((el, i) => [el.id, { el, roles: entry.template.elements[i]!.roles ?? {} }])) };
}

/** Puts a piece in Our style: its own look kept, and every part still as its design had it following the style. */
export function putOn<T extends Worn>(piece: T): T {
  const entry = designOfId(piece.designId);
  if (piece.currentLook || !entry || !takesStyle(entry)) return piece;
  const design = drawnFrom(entry, piece);
  // The cards every wedding starts with are this design laid out by code, under names of their own.
  const starter = entry.id === FIRST_DESIGN ? initialSuite().pieces[0]!.template.elements : [];
  const free = new Set([...design.elements.keys()].filter((id) => !piece.template.elements.some((el) => el.id === id)));
  const renamed = new Map<string, string>();

  const elements = piece.template.elements.map((el): CardElement => {
    let from = design.elements.get(el.id);
    let start: CardElement | undefined;
    if (!from) {
      const at = starter.findIndex((one, i) => {
        const id = entry.template.elements[i]!.id;
        return free.has(id) && one.kind === el.kind && (says(one) === says(el) || Object.keys(design.elements.get(id)!.roles).every((path) => valueAt(one, path) === valueAt(el, path)));
      });
      if (at < 0) return el;
      start = starter[at];
      from = design.elements.get(entry.template.elements[at]!.id)!;
      free.delete(from.el.id);
      renamed.set(el.id, from.el.id);
    }
    const { el: asDesigned, roles } = from;
    const kept = Object.entries(roles).filter(([path]) => [asDesigned, start].some((was) => was && valueAt(was, path) === valueAt(el, path)));
    return { ...el, id: asDesigned.id, roles: Object.fromEntries(kept) };
  });

  const overrides = Object.fromEntries(
    Object.entries(piece.template.overrides ?? {}).map(([row, byId]) => [row, Object.fromEntries(Object.entries(byId).map(([id, patch]) => [renamed.get(id) ?? id, patch]))]),
  );
  const roles = piece.template.backgroundHex === design.template.backgroundHex ? entry.template.roles! : {};
  const { card, sheet, template, designId } = piece;
  return { ...piece, currentLook: { card, sheet, template, designId }, template: { ...template, elements, overrides, roles } };
}

/** Back to the look the piece had, with the words typed and the boxes added since. */
export function takeOff<T extends Worn>(piece: T): T {
  if (!piece.currentLook) return piece;
  const own = piece.currentLook.template;
  // Its boxes by the names they go by in Our style, which for a wedding's first cards are not their own.
  const names = putOn({ ...piece, ...piece.currentLook, currentLook: null }).template.elements.map((el) => el.id);
  const now = new Map(piece.template.elements.map((el) => [el.id, el]));
  const entry = designOfId(piece.designId);
  const designed: ReturnType<typeof drawnFrom>["elements"] = entry ? drawnFrom(entry, piece).elements : new Map();
  const elements = own.elements.map((el, i) => {
    const typed = now.get(names[i]!);
    const asDesigned = designed.get(names[i]!)?.el;
    return typed?.kind === el.kind && !(asDesigned && says(typed) === says(asDesigned)) ? withWords(el, typed) : el;
  });
  const added = piece.template.elements.filter((el) => !designed.has(el.id) && !names.includes(el.id));
  return { ...piece, ...piece.currentLook, currentLook: null, template: { ...own, elements: [...elements, ...added] } };
}

const withWords = (el: CardElement, from: CardElement): CardElement =>
  ({ ...el, ...Object.fromEntries(WORDS.filter((key) => key in from).map((key) => [key, (from as unknown as Values)[key]])) }) as CardElement;

// ── Drawn in it ──────────────────────────────────────────────────────────────

/** The last way each template was drawn: a piece is read on every change to the wedding, and must stay the same object while it is the same. */
const drawn = new WeakMap<Template, { as: string; piece: CurrentLook }>();

/** A piece as it is drawn: one in Our style in that style, any other as it is. */
export function inStyle<T extends Worn>(piece: T, style: Style | null): T {
  if (!piece.currentLook || !style) return piece;
  const as = JSON.stringify([style, piece.card, piece.sheet, piece.designId]);
  const last = drawn.get(piece.template);
  if (last?.as === as) return { ...piece, ...last.piece };
  const { card, sheet, template, designId } = filledIn(laidOut(piece, style), style);
  drawn.set(piece.template, { as, piece: { card, sheet, template, designId } });
  return { ...piece, card, sheet, template, designId };
}

/**
 * The piece in the style's layout: the design of the same kind drawn that way.
 * What the couple did goes across — their words, a colour or font they set, the
 * boxes they added or took off. Where they moved a box to does not.
 */
function laidOut<T extends Worn>(piece: T, style: Style): T {
  const from = designOfId(piece.designId);
  const to = from?.layout && GALLERY.find((entry) => entry.kind === from.kind && entry.layout === style.layout);
  if (!from || !to || from.id === to.id) return piece;
  const old = drawnFrom(from, piece);
  const next = drawnFrom(to, piece);
  const held = new Map(piece.template.elements.map((el) => [el.id, el]));

  const elements = next.template.elements.flatMap((el): CardElement[] => {
    const { roles } = next.elements.get(el.id)!;
    const was = old.elements.get(el.id);
    const now = held.get(el.id);
    if (!was) return [{ ...el, roles }];
    // Taken off this piece, so it stays off.
    if (!now) return [];
    let made = now.kind === el.kind && says(now) !== says(was.el) ? withWords(el, now) : el;
    const follows = { ...roles };
    for (const path of Object.keys(was.roles)) {
      if (now.roles?.[path] || !(path in roles)) continue;
      made = withValue(made, path, valueAt(now, path));
      delete follows[path];
    }
    return [{ ...made, roles: follows }];
  });
  const top = Math.max(0, ...elements.map((el) => el.z)) + 1;
  const added = piece.template.elements.filter((el) => !old.elements.has(el.id)).map((el) => ({ ...el, z: el.z + top }));
  // One guest's own words stay theirs; where a box was moved for them was for the other layout.
  const overrides = Object.fromEntries(
    Object.entries(piece.template.overrides ?? {}).map(([row, byId]) => [
      row,
      Object.fromEntries(Object.entries(byId).map(([id, { x, y, w, h, ...patch }]) => [id, old.elements.has(id) ? patch : { x, y, w, h, ...patch }])),
    ]),
  );
  return { ...piece, card: next.card, sheet: next.sheet, designId: to.id, template: { ...piece.template, elements: [...elements, ...added], overrides } };
}

function filledIn<T extends Worn>(piece: T, style: Style): T {
  const parts: Record<Part, string> = { ...paletteOf(style), heading: LETTERING[style.lettering].heading, body: LETTERING[style.lettering].body, strong: LETTERING[style.lettering].strong };
  const entry = designOfId(piece.designId);
  const designed = new Map(entry?.template.elements.map((el) => [el.id, el]));

  const fill = <E extends { roles?: Roles }>(into: E, design: E | undefined): E =>
    Object.entries(into.roles ?? {}).reduce((made, [path, part]) => {
      if (!path.endsWith("fontSizePt")) return withValue(made, path, parts[part]);
      // A size belongs to its font: with a font of their own, or no design to measure from, it stays.
      if (!into.roles![fontOf(path)] || !design) return made;
      const scale = FACE_SCALE[parts[part]]! / FACE_SCALE[valueAt(design, fontOf(path)) as string]!;
      return withValue(made, path, Math.round((valueAt(design, path) as number) * scale * 2) / 2);
    }, into);

  const template = fill(piece.template, undefined);
  // White is the paper itself: nothing to print.
  const backgroundHex = template.roles?.["backgroundHex"] && template.backgroundHex === "#ffffff" ? null : template.backgroundHex;
  return { ...piece, template: { ...template, backgroundHex, elements: template.elements.map((el) => fill(el, designed.get(el.id))) } };
}
