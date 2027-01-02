import { printCard } from "../geometry/pageLayout";
import type { CardSpec, SheetSpec } from "../types";

/** What a print shop asks about the print-shop PDF, ready to paste into an email. */
export function orderNote(card: CardSpec, sheet: SheetSpec, count: number, doubleSided: boolean): string {
  return [
    `Finished size: ${card.widthMm} × ${card.heightMm}mm`,
    `Quantity: ${count}, each one different`,
    doubleSided ? "Printed both sides: front and back on alternate pages" : "Printed one side, one to a page",
    `Bleed: ${printCard(card, sheet).bleedMm}mm, with crop marks`,
    "Colour: RGB PDF",
    "Paper or board weight: please advise",
  ].join("\n");
}
