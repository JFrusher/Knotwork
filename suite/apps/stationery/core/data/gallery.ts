import { rebindTemplate } from "../template/rebind";
import type { Look } from "@/lib/site/site";
import type { Booklet, CardElement, CardSpec, SheetSpec, Template } from "../types";
import addressLabel from "../../templates/address-label.json";
import escortCard from "../../templates/escort-card.json";
import finder from "../../templates/finder.json";
import floorPlan from "../../templates/floor-plan.json";
import placeCardClassic from "../../templates/place-card-classic.json";
import seatingBoard from "../../templates/seating-board.json";
import tableCard from "../../templates/table-card.json";
import saveTheDate from "../../templates/save-the-date.json";
import invitationClassic from "../../templates/invitation-classic.json";
import invitationHousehold from "../../templates/invitation-household.json";
import placeCardModern from "../../templates/place-card-modern.json";
import placeCardScript from "../../templates/place-card-script.json";
import saveTheDateModern from "../../templates/save-the-date-modern.json";
import saveTheDateScript from "../../templates/save-the-date-script.json";
import invitationModern from "../../templates/invitation-modern.json";
import invitationScript from "../../templates/invitation-script.json";
import invitationHouseholdModern from "../../templates/invitation-household-modern.json";
import invitationHouseholdScript from "../../templates/invitation-household-script.json";
import saveTheDateBanded from "../../templates/save-the-date-banded.json";
import invitationBanded from "../../templates/invitation-banded.json";
import invitationHouseholdBanded from "../../templates/invitation-household-banded.json";
import placeCardBanded from "../../templates/place-card-banded.json";
import orderOfServiceBanded from "../../templates/order-of-service-banded.json";
import saveTheDateCorners from "../../templates/save-the-date-corners.json";
import invitationCorners from "../../templates/invitation-corners.json";
import invitationHouseholdCorners from "../../templates/invitation-household-corners.json";
import placeCardCorners from "../../templates/place-card-corners.json";
import orderOfServiceCorners from "../../templates/order-of-service-corners.json";
import serviceDockets from "../../templates/service-dockets.json";
import tableMenu from "../../templates/table-menu.json";
import orderOfServiceClassic from "../../templates/order-of-service-classic.json";
import orderOfServiceModern from "../../templates/order-of-service-modern.json";
import orderOfServiceScript from "../../templates/order-of-service-script.json";

/**
 * The starter gallery (F2) — designs as files in `templates/`.
 *
 * Two jobs from one directory, which is why it earns its keep: a contributor
 * adds a `.json` and it appears in the picker, and every entry is exercised by
 * the test corpus, so a template that no longer renders fails the build rather
 * than the user's evening.
 *
 * A gallery entry is a DESIGN, not a project: no guest list, no assets. Applying
 * one keeps whatever data is already loaded, and rebinding re-attaches its
 * tokens to that data's columns.
 */
// `plaque` from before the rename, kept: it is the file format every template states.
export const GALLERY_FORMAT = "plaque-template";
const GALLERY_VERSION = 1;

export interface GalleryTemplate {
  format: typeof GALLERY_FORMAT;
  version: number;
  id: string;
  /** What it makes — a place card, an invitation. Designs of one kind are looks for the same thing. */
  kind: string;
  /** Which of a style's layouts it is, for a kind drawn in all of them. */
  layout?: Look;
  name: string;
  description: string;
  card: Pick<CardSpec, "widthMm" | "heightMm" | "fold" | "foldPositionMm" | "bleedMm">;
  /** What a design needs of the sheet, when it is more than paper — a board printed at its own size. */
  sheet?: Partial<SheetSpec>;
  /** Present for a booklet design: the order of service. */
  booklet?: Booklet;
  template: Template;
}

/**
 * Named rather than globbed. Vite inlined the whole directory at build time;
 * Next has no equivalent, so they are listed — which a bundler can check,
 * where a glob cannot.
 */
const FILES: Record<string, unknown> = {
  "address-label.json": addressLabel,
  "escort-card.json": escortCard,
  "finder.json": finder,
  "floor-plan.json": floorPlan,
  "place-card-classic.json": placeCardClassic,
  "seating-board.json": seatingBoard,
  "table-card.json": tableCard,
  "save-the-date.json": saveTheDate,
  "invitation-classic.json": invitationClassic,
  "invitation-household.json": invitationHousehold,
  "place-card-modern.json": placeCardModern,
  "place-card-script.json": placeCardScript,
  "save-the-date-modern.json": saveTheDateModern,
  "save-the-date-script.json": saveTheDateScript,
  "invitation-modern.json": invitationModern,
  "invitation-script.json": invitationScript,
  "invitation-household-modern.json": invitationHouseholdModern,
  "invitation-household-script.json": invitationHouseholdScript,
  "save-the-date-banded.json": saveTheDateBanded,
  "invitation-banded.json": invitationBanded,
  "invitation-household-banded.json": invitationHouseholdBanded,
  "place-card-banded.json": placeCardBanded,
  "order-of-service-banded.json": orderOfServiceBanded,
  "save-the-date-corners.json": saveTheDateCorners,
  "invitation-corners.json": invitationCorners,
  "invitation-household-corners.json": invitationHouseholdCorners,
  "place-card-corners.json": placeCardCorners,
  "order-of-service-corners.json": orderOfServiceCorners,
  "service-dockets.json": serviceDockets,
  "table-menu.json": tableMenu,
  "order-of-service-classic.json": orderOfServiceClassic,
  "order-of-service-modern.json": orderOfServiceModern,
  "order-of-service-script.json": orderOfServiceScript,
};

/** Returns the offending field, or null. Named so a bad contribution is findable. */
export function validateGalleryTemplate(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return "not an object";
  const t = value as Record<string, unknown>;
  if (t["format"] !== GALLERY_FORMAT) return "format";
  if (t["version"] !== GALLERY_VERSION) return "version";
  for (const key of ["id", "kind", "name", "description"]) {
    if (typeof t[key] !== "string" || !t[key]) return key;
  }
  if (typeof t["card"] !== "object" || t["card"] === null) return "card";
  const card = t["card"] as Record<string, unknown>;
  for (const key of ["widthMm", "heightMm", "foldPositionMm", "bleedMm"]) {
    const n = card[key];
    if (typeof n !== "number" || !Number.isFinite(n)) return `card.${key}`;
  }
  if (t["sheet"] !== undefined && (typeof t["sheet"] !== "object" || t["sheet"] === null)) return "sheet";
  const template = t["template"] as Record<string, unknown> | undefined;
  if (!template || !Array.isArray(template["elements"])) return "template.elements";
  if (template["elements"].length === 0) return "template.elements";

  // Every element needs the fields the resolver reads; a half-written one would
  // render as nothing at all, which is the failure a gallery must not ship.
  for (const [index, element] of (template["elements"] as unknown[]).entries()) {
    if (typeof element !== "object" || element === null) return `template.elements[${index}]`;
    const el = element as Record<string, unknown>;
    if (typeof el["kind"] !== "string" || typeof el["id"] !== "string") {
      return `template.elements[${index}].kind`;
    }
    for (const key of ["x", "y", "w", "h", "z"]) {
      if (typeof el[key] !== "number" || !Number.isFinite(el[key])) {
        return `template.elements[${index}].${key}`;
      }
    }
  }
  return null;
}

export const GALLERY: GalleryTemplate[] = Object.entries(FILES)
  .flatMap(([path, value]) => {
    const bad = validateGalleryTemplate(value);
    if (bad) {
      console.error(`${path}: invalid "${bad}" — leaving it out of the gallery.`);
      return [];
    }
    return [value as GalleryTemplate];
  })
  .sort((a, b) => a.name.localeCompare(b.name));

/**
 * Whether `entry` can restyle a piece made from `designId`: it is another look
 * for the same thing. A piece made from no design is not anything yet, so it
 * can become any card or board; a booklet only ever becomes a booklet.
 */
export function canRestyle(entry: GalleryTemplate, piece: { designId: string | null; booklet: Booklet | null }): boolean {
  const from = GALLERY.find((g) => g.id === piece.designId);
  return from ? from.kind === entry.kind : Boolean(entry.booklet) === Boolean(piece.booklet);
}

/** The columns gallery designs are written against. */
const SAMPLE_HEADERS = ["First Name", "Last Name", "Table", "Dietary"];

/**
 * A gallery design over a piece's card and sheet: its sizes, and its template
 * rebound to the columns the data has (S-B.1), with no per-guest tweaks.
 */
export function fromGallery(
  entry: GalleryTemplate,
  card: CardSpec,
  sheet: SheetSpec,
  headers: string[],
): { designId: string; card: CardSpec; sheet: SheetSpec; template: Template; booklet: Booklet | null } {
  // What each part is for is the design's to say: a piece takes it on only when it is put in Our style.
  const { roles: _roles, ...template } = entry.template;
  const elements = template.elements.map(({ roles: _own, ...el }) => el as CardElement);
  return {
    designId: entry.id,
    booklet: entry.booklet ?? null,
    card: { ...card, ...entry.card },
    sheet: { ...sheet, ...entry.sheet },
    template: rebindTemplate({ ...template, elements, overrides: {} }, SAMPLE_HEADERS, headers).template,
  };
}
