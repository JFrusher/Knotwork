import { migrate } from "@jfrusher/knotwork";
import { describe, expect, it } from "vitest";
import { venueSheet } from "@/components/tables/venueSheet";
import { readTableSetups } from "@/lib/model/slices";
import { inOurColours } from "./colours";

const thing = (id: string, kind: string, colour = "") => ({ id, kind, name: kind, x: 0, y: 0, width: 5, height: 5, turn: 0, colour, brings: "venue", note: "" });
const tableSetups = { setups: [{ id: "s", name: "Ours", place: [thing("n", "napkin"), thing("m", "napkin", "#101010"), thing("p", "plate")], middle: [], tableIds: [] }] };
const style = { colours: "burgundy" };

describe("a setup in the couple's colours", () => {
  it("gives the cloth and any napkin nobody coloured the colours from Our style, in what the venue is sent too", () => {
    const [setup] = venueSheet(migrate({ tableSetups, style })).setups;
    expect(setup!.cloth).toBe("#f6eaea");
    expect(setup!.place.map((item) => item.colour)).toEqual(["#c39aa2", "#101010", ""]);
  });

  it("keeps a cloth the couple chose, and changes nothing before they have a style", () => {
    const [setup] = readTableSetups(migrate({ tableSetups })).setups;
    expect(inOurColours({ ...setup!, cloth: "#202020" }, style).cloth).toBe("#202020");
    expect(inOurColours(setup!, undefined)).toEqual(setup);
  });

  it("is read back from the wedding only when it is a plain colour", () => {
    const read = (cloth: string) => readTableSetups(migrate({ tableSetups: { setups: [{ ...tableSetups.setups[0], cloth }] } })).setups[0]!.cloth;
    expect([read("#abcdef"), read("url(x)")]).toEqual(["#abcdef", undefined]);
  });
});
