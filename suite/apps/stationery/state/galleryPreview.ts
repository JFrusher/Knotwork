import type { Knotwork } from "@jfrusher/knotwork";
import { weddingGuestBlocks } from "@/lib/ceremony/guestCopy";
import { bookletRows } from "../core/data/booklet";
import type { GuestRow } from "../core/data/rows";
import { fromGallery, type GalleryTemplate } from "../core/data/gallery";
import { artefactsOf } from "../core/data/parts";
import { resolveCard } from "../core/template/bindings";
import { defaultCard, defaultSheet } from "../core/template/defaults";
import { makeResolveOptions } from "../core/template/resolve";
import type { LoadedFont } from "../core/text/measure";
import type { RoomScene, Sheet } from "../core/types";
import type { Style } from "@/lib/style/style";
import { inStyle, putOn } from "./ourStyle";
import { bookletFacts, BOOKLET_COLUMNS } from "./weddingFacts";
import { roomRows } from "./fromRoom";

/**
 * What a gallery design would print first for this wedding — a booklet's
 * cover, a card for its first guest, a board of its room — as a one-card
 * sheet for the gallery to draw. The wedding's own names, so a couple choose
 * by how their own day looks in it. With a `style`, in that. With a `guest`, the
 * card is theirs, not the first guest's: for a sample that names nobody.
 */
export function galleryPreview(entry: GalleryTemplate, doc: Knotwork, fonts: Map<string, LoadedFont>, room: RoomScene, style: Style | null = null, guest?: GuestRow): Sheet {
  const room0 = roomRows(doc);
  const { rows, headers } = entry.booklet
    ? { rows: bookletRows(bookletFacts(doc), 1).rows, headers: [...BOOKLET_COLUMNS] }
    : { rows: guest ? [guest] : room0.rows, headers: room0.headers };
  const made = { ...fromGallery(entry, defaultCard(), defaultSheet(), headers), currentLook: null };
  const { card, template } = style ? inStyle(putOn(made), style) : made;
  const first = artefactsOf(template, rows, headers)[0];
  const resolve = makeResolveOptions(fonts, {}, new Map(), {}, room, entry.booklet ? weddingGuestBlocks(doc) : null);
  const scene = first ? resolveCard(template, first.row, card, resolve, first.rows).scene : { elements: [], backgroundHex: template.backgroundHex };
  return {
    index: 0,
    pageWidthMm: card.widthMm,
    pageHeightMm: card.heightMm,
    cards: [{ origin: { x: 0, y: 0 }, footprint: { w: card.widthMm, h: card.heightMm }, artefactIndex: 0, bleedMm: 0, scene }],
    guides: { cropMarks: [], cutLines: [], foldGuides: [], bleedBoxes: [] },
  };
}
