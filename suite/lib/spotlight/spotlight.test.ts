import { describe, expect, it } from "vitest";
import { NO_TIPS_YET, type TipState } from "@/lib/tips/tips";
import { chooseSpotlight, SPOTLIGHTS } from "./spotlight";

const both = new Set(["place-cards", "timeline"]);
const all = SPOTLIGHTS.map((s) => s.id);

describe("spotlights", () => {
  it("shows only features the wedding has", () => {
    expect(chooseSpotlight(new Set(["timeline"]), NO_TIPS_YET, "2026-12-21").spotlight?.id).toBe("guest-link");
    expect(chooseSpotlight(new Set(["delegation"]), { ...NO_TIPS_YET, muted: ["guest-link"] }, "2026-12-21").spotlight?.id).toBe("helper-link");
    // The ones that belong to no tool are always on offer.
    expect(chooseSpotlight(new Set(), { ...NO_TIPS_YET, muted: ["guest-link"] }, "2026-12-21").spotlight?.id).toBe("find-anything");
  });

  it("shows one a day, then the next, then goes round again", () => {
    let state: TipState = NO_TIPS_YET;
    const ids = ["2026-12-21", "2026-12-21", "2026-12-22", "2026-12-23"].map((day) => {
      const chosen = chooseSpotlight(both, state, day);
      state = chosen.state;
      return chosen.spotlight?.id;
    });
    expect(ids).toEqual(["choose-a-seat", "choose-a-seat", "guest-link", "seat-to-card"]);
  });

  it("never shows one that was muted", () => {
    expect(chooseSpotlight(both, { ...NO_TIPS_YET, muted: all }, "2026-12-21").spotlight).toBeNull();
  });
});
