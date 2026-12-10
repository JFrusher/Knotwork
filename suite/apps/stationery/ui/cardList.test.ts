import { describe, expect, it } from "vitest";
import type { Artefact } from "../core/data/artefacts";
import { cardStatus, matchesFilter, matchesQuery } from "./cardList";

const card = (row: Record<string, string>, label = "Alex"): Artefact =>
  ({ row, rows: [row], label }) as unknown as Artefact;

describe("cardStatus", () => {
  it("calls a guest with an empty Table unseated, whatever the fit", () => {
    expect(cardStatus(card({ Table: " " }), 0)).toBe("unseated");
  });
  it("reads fit from headroom, and trusts a card whose analysis has not run", () => {
    expect(cardStatus(card({ Table: "T1" }), 0)).toBe("overflow");
    expect(cardStatus(card({ Table: "T1" }), 0.8)).toBe("shrunk");
    expect(cardStatus(card({ Table: "T1" }), undefined)).toBe("ok");
  });
  it("does not call a list without a Table column unseated", () => {
    expect(cardStatus(card({ Name: "Alex" }), 1)).toBe("ok");
  });
});

describe("filters", () => {
  it("shrunk covers overflow too", () => {
    expect(matchesFilter("shrunk", "overflow", false)).toBe(true);
    expect(matchesFilter("shrunk", "ok", false)).toBe(false);
  });
  it("searches the name and the table", () => {
    expect(matchesQuery("table 4", card({ Table: "Table 4" }))).toBe(true);
    expect(matchesQuery("zed", card({ Table: "Table 4" }))).toBe(false);
  });
});
