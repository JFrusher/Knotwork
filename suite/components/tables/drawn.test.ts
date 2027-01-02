import { migrate } from "@jfrusher/knotwork";
import { describe, expect, it } from "vitest";
import { venueSheet } from "./venueSheet";

const thing = (kind: string, width: number, height: number) => ({ id: kind, kind, name: kind, x: 0, y: 0, width, height, turn: 0, colour: "", brings: "venue", note: "" });
const piece = (designId: string, widthMm: number, heightMm: number, fold = "none", foldPositionMm = 0) => ({ id: designId, designId, card: { widthMm, heightMm, fold, foldPositionMm }, template: { elements: [] } });
const stationery = { version: 3, pieces: [piece("place-card-classic", 85, 110, "horizontal", 55), piece("table-menu", 100, 200), piece("table-card", 148, 210)] };
const sizes = (place: ReturnType<typeof thing>[], from: unknown = stationery) =>
  venueSheet(migrate({ tableSetups: { setups: [{ id: "s", name: "Ours", place, middle: [], tableIds: [] }] }, stationery: from })).setups[0]!.place.map(({ width, height }) => [width, height]);

describe("paper on the table", () => {
  it("is drawn at the size Stationery prints it: a tent card as the face that stands", () => {
    expect(sizes([thing("card", 9, 4), thing("menu", 10.5, 21), thing("number", 10, 4)])).toEqual([[8.5, 5.5], [10, 20], [14.8, 21]]);
  });

  it("keeps a size the couple set, and the usual one where nothing is designed", () => {
    expect(sizes([thing("card", 7, 3), thing("menu", 10.5, 21)], null)).toEqual([[7, 3], [10.5, 21]]);
    expect(sizes([thing("card", 7, 3)])).toEqual([[7, 3]]);
  });
});
