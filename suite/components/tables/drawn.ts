import type { Knotwork } from "@jfrusher/knotwork";
import type { CardSpec } from "@/apps/stationery/core/types";
import { readDesignId } from "@/apps/stationery/state/persist";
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
  if (!design) return null;
  const card = storedPieces(stationery)
    .filter((piece) => isRecord(piece["card"]))
    .find((piece) => readDesignId(piece["designId"], String(piece["id"]), piece["card"] as CardSpec)?.startsWith(design))?.["card"] as CardSpec | undefined;
  if (!card) return null;
  // The front is what stands facing the guest: before a vertical fold, after a horizontal one.
  const width = (card.fold === "vertical" ? card.foldPositionMm : card.widthMm) / 10;
  const height = (card.fold === "horizontal" ? card.heightMm - card.foldPositionMm : card.heightMm) / 10;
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
