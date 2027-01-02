import type { Knotwork } from "@jfrusher/knotwork";
import { isRecord, storedPieces } from "@/apps/stationery/state/suite";
import type { SetupItem, SetupItemKind, TableSetup } from "@/lib/model/types";
import { inOurColours } from "@/lib/tables/colours";
import { KINDS } from "@/lib/tables/kinds";

/** The paper Stationery makes, and the gallery designs (`designId`) that print it. */
const PRINTED: Partial<Record<SetupItemKind, string>> = { card: "place-card", menu: "table-menu", number: "table-card" };
export const PRINTED_WORDS: Partial<Record<SetupItemKind, string>> = { card: "place cards", menu: "menus", number: "table cards" };

/** The face of the finished, folded piece of this kind, in centimetres, or null when none is designed. */
function printedSize(kind: SetupItemKind, stationery: unknown): { width: number; height: number } | null {
  const design = PRINTED[kind];
  const card = design && storedPieces(stationery).find((piece) => String(piece["designId"]).startsWith(design))?.["card"];
  if (!isRecord(card)) return null;
  const cm = (side: "widthMm" | "heightMm", folded: "vertical" | "horizontal") => Number(card["fold"] === folded ? card["foldPositionMm"] : card[side]) / 10;
  const width = cm("widthMm", "vertical");
  const height = cm("heightMm", "horizontal");
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Whether a thing is still drawn at the size Stationery prints, not one the couple typed over the usual. */
export const followsPrint = (item: SetupItem, stationery: unknown): boolean =>
  item.width === KINDS[item.kind].width && item.height === KINDS[item.kind].height && printedSize(item.kind, stationery) !== null;

/** The setup as it is drawn: in the couple's colours, with their paper at its real size. */
export function asDrawn(setup: TableSetup, doc: Pick<Knotwork, "style" | "stationery">): TableSetup {
  const coloured = inOurColours(setup, doc.style);
  const sized = (items: SetupItem[]) => items.map((item) => (followsPrint(item, doc.stationery) ? { ...item, ...printedSize(item.kind, doc.stationery) } : item));
  return { ...coloured, place: sized(coloured.place), middle: sized(coloured.middle) };
}
