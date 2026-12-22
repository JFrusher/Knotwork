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

/**
 * What of the style a print of this piece was made in, or null when it was in a
 * look of its own: a change of it makes a reprint not match. A design drawn one
 * way only looks the same in every layout.
 */
export function styleOnPaper(piece: Pick<Design, "currentLook" | "designId">, doc: Knotwork): Partial<Style> | null {
  const style = piece.currentLook && cardStyle(doc);
  if (!style || designOfId(piece.designId)?.layout) return style;
  const { layout: _layout, ...rest } = style;
  return rest;
}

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

// ── What the couple did, from one look to another ───────────────────────────

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `to`, with everything of `mine` that is no longer as it `was`, except for the keys named. */
function carry<T extends object>(mine: T, was: T, to: T, except: readonly string[] = []): T {
  const made = { ...to } as Values;
  for (const key of new Set([...Object.keys(mine), ...Object.keys(was)])) {
    const value = (mine as Values)[key];
    if (except.includes(key) || same(value, (was as Values)[key])) continue;
    if (value === undefined) delete made[key];
    else made[key] = value;
  }
  return made as T;
}

/** `mine` with these parts as they were, so that how they are now does not count as a change. */
const asItWas = <T extends object>(mine: T, was: T, paths: string[]): T =>
  paths.reduce((made, path) => (valueAt(mine, path) === undefined ? made : withValue(made, path, valueAt(was, path))), mine);

/** Where a box is belongs to a layout, so it is not carried to another. */
const PLACE = ["x", "y", "w", "h"] as const;
const OWN = ["id", "roles", "z", ...PLACE] as const;

/** Boxes the couple added, over the boxes of another layout, or under them if they were under. */
function restacked(added: CardElement[], old: CardElement[], next: CardElement[]): CardElement[] {
  const bottom = Math.min(...old.map((el) => el.z));
  const lower = Math.min(...next.map((el) => el.z)) - bottom;
  const top = Math.max(0, ...next.map((el) => el.z)) + 1;
  return added.map((el) => ({ ...el, z: el.z + (el.z < bottom ? lower : top) }));
}

const BACK = "back:";
/** A front element's copy on the back of the card, named after it so the two change together. */
export const backOf = (el: CardElement): CardElement => ({ ...el, id: BACK + el.id, side: "back" });
const hasBacks = (template: Template) => template.elements.some((el) => el.id.startsWith(BACK));

// ── Into Our style, and back ─────────────────────────────────────────────────

/** What a box says, or draws from: the couple's words, not its look. */
const WORDS = ["template", "itemTemplate", "headingTemplate", "groupBy", "sortBy", "data", "bullet", "skipEmpty", "sourceField", "rules", "fallbackIconId"] as const;
const says = (el: CardElement) => JSON.stringify(WORDS.map((key) => (el as unknown as Values)[key]));

/** A design as this piece would have it: its columns' names, its back if it has one, and what each part is for. */
function drawnFrom(entry: GalleryTemplate, piece: Pick<Worn, "card" | "sheet" | "template">) {
  const made = fromGallery(entry, piece.card, piece.sheet, [...(entry.booklet ? BOOKLET_COLUMNS : ROOM_COLUMNS)]);
  const fronts = made.template.elements.map((el, i) => ({ el, roles: entry.template.elements[i]!.roles ?? {} }));
  const all = hasBacks(piece.template) ? [...fronts, ...fronts.map(({ el, roles }) => ({ el: backOf(el), roles }))] : fronts;
  return { ...made, elements: new Map(all.map((one) => [one.el.id, one])) };
}

/** Puts a piece in Our style: its own look kept, and every part still as its design had it following the style. */
export function putOn<T extends Worn>(piece: T): T {
  const entry = designOfId(piece.designId);
  if (piece.currentLook || !entry || !takesStyle(entry)) return piece;
  const design = drawnFrom(entry, piece);
  const renamed = entry.id === FIRST_DESIGN ? starterNames(piece.template, design.elements) : new Map<string, { id: string; start: CardElement }>();

  const elements = piece.template.elements.map((el): CardElement => {
    const starter = renamed.get(el.id);
    const from = design.elements.get(starter?.id ?? el.id);
    if (!from) return el;
    // One of the cards every wedding starts with becomes the design it was laid out after, with whatever was changed on it.
    const now = starter ? carry(el, starter.start, from.el, ["id"]) : el;
    const follows = Object.entries(from.roles).filter(([path]) => valueAt(from.el, path) === valueAt(now, path));
    return { ...now, roles: Object.fromEntries(follows) };
  });

  const overrides = Object.fromEntries(
    Object.entries(piece.template.overrides ?? {}).map(([row, byId]) => [row, Object.fromEntries(Object.entries(byId).map(([id, patch]) => [renamed.get(id)?.id ?? id, patch]))]),
  );
  const roles = piece.template.backgroundHex === design.template.backgroundHex ? entry.template.roles! : {};
  const { card, sheet, template, designId } = piece;
  return { ...piece, currentLook: { card, sheet, template, designId }, template: { ...template, elements, overrides, roles } };
}

/**
 * The cards every wedding starts with are the first design laid out by code,
 * under names of their own: which box of the design each is, by what it says or
 * how it looks, and how it started.
 */
function starterNames(template: Template, design: ReturnType<typeof drawnFrom>["elements"]) {
  const starter = initialSuite().pieces[0]!.template.elements;
  const ids = designOfId(FIRST_DESIGN)!.template.elements.map((el) => el.id);
  const free = new Set(ids.filter((id) => !template.elements.some((el) => el.id === id)));
  const names = new Map<string, { id: string; start: CardElement }>();
  for (const el of template.elements) {
    if (design.has(el.id) || el.id.startsWith(BACK)) continue;
    const at = starter.findIndex(
      (one, i) => free.has(ids[i]!) && one.kind === el.kind && (says(one) === says(el) || Object.keys(design.get(ids[i]!)!.roles).every((path) => valueAt(one, path) === valueAt(el, path))),
    );
    if (at < 0) continue;
    free.delete(ids[at]!);
    names.set(el.id, { id: ids[at]!, start: starter[at]! });
    names.set(BACK + el.id, { id: BACK + ids[at]!, start: backOf(starter[at]!) });
  }
  return names;
}

/** Back to the look the piece had. Whatever else was changed since stays changed: the words, one guest's card, how it is printed. */
export function takeOff<T extends Worn>(piece: T): T {
  if (!piece.currentLook) return piece;
  const kept = piece.currentLook;
  const fronts = kept.template.elements;
  const own: Template = hasBacks(piece.template) && !hasBacks(kept.template) ? { ...kept.template, elements: [...fronts, ...fronts.map(backOf)] } : kept.template;
  // The piece had nothing been changed since, which is what tells a change from the look. Its boxes are `own`'s, in order, then the layout's.
  const put = putOn({ ...piece, ...kept, template: own, currentLook: null });
  const fresh = inLayoutOf(put, designOfId(piece.designId));
  const was = new Map(fresh.template.elements.map((el) => [el.id, el]));
  const now = new Map(piece.template.elements.map((el) => [el.id, el]));
  const names = put.template.elements.map((el) => el.id);

  const elements = own.elements.flatMap((el, i): CardElement[] => {
    const [before, mine] = [was.get(names[i]!), now.get(names[i]!)];
    if (!before) return [el];
    // A frame or a band is look; anything that says something was taken off for good.
    if (!mine) return el.kind === "rect" || el.kind === "line" ? [el] : [];
    return [carry(asItWas(mine, before, Object.keys(before.roles ?? {})), before, el, OWN)];
  });
  const added = restacked(piece.template.elements.filter((el) => !was.has(el.id)), fresh.template.elements, own.elements);

  const ownId = new Map(names.map((id, i) => [id, own.elements[i]!.id]));
  const nameOf = new Map(names.map((id, i) => [own.elements[i]!.id, id]));
  const patches = Object.fromEntries(
    [...new Set([...Object.keys(own.overrides ?? {}), ...Object.keys(piece.template.overrides ?? {})])].map((row) => {
      const [mine, before, to] = [piece.template.overrides?.[row] ?? {}, fresh.template.overrides?.[row] ?? {}, own.overrides?.[row] ?? {}];
      const ids = new Set([...Object.keys(to), ...Object.keys(mine).map((id) => ownId.get(id) ?? id)]);
      const byId = [...ids].map((id) => {
        const name = nameOf.get(id) ?? id;
        return [id, was.has(name) ? carry(mine[name] ?? {}, before[name] ?? {}, to[id] ?? {}, PLACE) : (mine[name] ?? to[id])] as const;
      });
      return [row, Object.fromEntries(byId.filter(([, patch]) => patch && Object.keys(patch).length > 0))];
    }),
  );
  const template = carry(asItWas(piece.template, fresh.template, Object.keys(fresh.template.roles ?? {})), fresh.template, own, ["elements", "overrides", "roles"]);
  return {
    ...piece,
    currentLook: null,
    designId: kept.designId,
    card: carry(piece.card, fresh.card, kept.card),
    sheet: carry(piece.sheet, fresh.sheet, kept.sheet),
    template: { ...template, elements: [...elements, ...added], ...(own.overrides || Object.keys(patches).length > 0 ? { overrides: patches } : {}) },
  };
}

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

/** The piece in the style's layout: the design of the same kind drawn that way. */
function laidOut<T extends Worn>(piece: T, style: Style): T {
  const from = designOfId(piece.designId);
  return inLayoutOf(piece, from?.layout && GALLERY.find((entry) => entry.kind === from.kind && entry.layout === style.layout));
}

/**
 * A piece in Our style as design `to` has it. What the couple did goes across:
 * everything they changed, the boxes they added or took off. Where they moved a
 * box to does not.
 */
function inLayoutOf<T extends Worn>(piece: T, to: GalleryTemplate | undefined): T {
  const from = designOfId(piece.designId);
  if (!from || !to || from.id === to.id) return piece;
  const old = drawnFrom(from, piece);
  const next = drawnFrom(to, piece);
  const held = new Map(piece.template.elements.map((el) => [el.id, el]));

  const elements = [...next.elements.values()].flatMap(({ el, roles }): CardElement[] => {
    const was = old.elements.get(el.id);
    const mine = held.get(el.id);
    if (!was) return [{ ...el, roles }];
    // Taken off this piece, so it stays off.
    if (!mine) return [];
    const byHand = Object.keys(was.roles).filter((path) => !mine.roles?.[path]);
    const made = carry(asItWas(mine, was.el, Object.keys(mine.roles ?? {})), was.el, el, OWN);
    return [{ ...made, roles: Object.fromEntries(Object.entries(roles).filter(([path]) => !byHand.includes(path))) }];
  });
  const added = restacked(piece.template.elements.filter((el) => !old.elements.has(el.id)), [...old.elements.values()].map(({ el }) => el), elements);
  const overrides = Object.fromEntries(
    Object.entries(piece.template.overrides ?? {}).map(([row, byId]) => [row, Object.fromEntries(Object.entries(byId).map(([id, patch]) => [id, old.elements.has(id) ? carry(patch, {}, {}, PLACE) : patch]))]),
  );
  return {
    ...piece,
    card: carry(piece.card, old.card, next.card),
    sheet: carry(piece.sheet, old.sheet, next.sheet),
    designId: to.id,
    template: { ...piece.template, elements: [...elements, ...added], overrides },
  };
}

function filledIn<T extends Worn>(piece: T, style: Style): T {
  const parts: Record<Part, string> = { ...paletteOf(style), heading: LETTERING[style.lettering].heading, body: LETTERING[style.lettering].body, strong: LETTERING[style.lettering].strong };
  // A size is measured from the design's, or from its own for a copy the design does not have.
  const designed = new Map(designOfId(piece.designId)?.template.elements.map((el) => [el.id, el]));

  const fill = <E extends { roles?: Roles }>(into: E, design: E): E =>
    Object.entries(into.roles ?? {}).reduce((made, [path, part]) => {
      if (!path.endsWith("fontSizePt")) return withValue(made, path, parts[part]);
      // A size belongs to its font: with a font of their own, it stays.
      if (!into.roles![fontOf(path)]) return made;
      const scale = FACE_SCALE[parts[part]]! / FACE_SCALE[valueAt(design, fontOf(path)) as string]!;
      return withValue(made, path, Math.round((valueAt(design, path) as number) * scale * 2) / 2);
    }, into);

  const template = fill(piece.template, piece.template);
  // White is the paper itself: nothing to print.
  const backgroundHex = template.roles?.["backgroundHex"] && template.backgroundHex === "#ffffff" ? null : template.backgroundHex;
  return { ...piece, template: { ...template, backgroundHex, elements: template.elements.map((el) => fill(el, designed.get(el.id.replace(BACK, "")) ?? el)) } };
}
