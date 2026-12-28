import { describe, expect, it } from "vitest";
import { chooseTip, NO_TIPS_YET, readTipState, type TipState } from "./tips";
import type { summarise } from "@/lib/model/content";

type Wedding = ReturnType<typeof summarise>;
const wedding = (more: Partial<Wedding> = {}): Wedding => ({
  names: "", date: "", venue: "", guests: 0, tables: 0, blocks: 0, crew: 0, jobs: 0, shots: 0, walking: 0, boxes: 0, setups: 0, bar: 0, money: 0, site: 0, siteChoices: 0, style: 0, ...more,
});
const all = new Set(["place-cards", "ceremony", "checklist", "bar", "money", "boxes", "binder"]);

describe("tips", () => {
  it("says nothing to an empty wedding", () => {
    expect(chooseTip(wedding(), all, NO_TIPS_YET, "2026-12-21").tip).toBeNull();
  });

  it("offers a tool only while the wedding does not show it", () => {
    const w = wedding({ guests: 30 });
    expect(chooseTip(w, all, NO_TIPS_YET, "2026-12-21").tip?.id).toBe("checklist");
    expect(chooseTip(w, new Set(), NO_TIPS_YET, "2026-12-21").tip).toBeNull();
  });

  it("keeps today's tip all day and offers no second one", () => {
    const w = wedding({ guests: 30 });
    const first = chooseTip(w, all, NO_TIPS_YET, "2026-12-21");
    expect(chooseTip(w, all, first.state, "2026-12-21").tip?.id).toBe("checklist");
  });

  it("moves to the next tip tomorrow, and goes round again only after each was shown", () => {
    const w = wedding({ guests: 30 });
    let state: TipState = NO_TIPS_YET;
    const days = ["2026-12-21", "2026-12-22", "2026-12-23"];
    const ids = days.map((day) => {
      const chosen = chooseTip(w, all, state, day);
      state = chosen.state;
      return chosen.tip?.id;
    });
    expect(ids).toEqual(["checklist", "bar", "checklist"]);
  });

  it("never offers a tip that was muted", () => {
    const state: TipState = { ...NO_TIPS_YET, muted: ["checklist", "bar"] };
    expect(chooseTip(wedding({ guests: 30 }), all, state, "2026-12-21").tip).toBeNull();
  });

  it("offers Boxes only in the last sixty days", () => {
    expect(chooseTip(wedding({ date: "2027-03-01" }), all, NO_TIPS_YET, "2026-12-21").tip).toBeNull();
    expect(chooseTip(wedding({ date: "2027-02-01" }), all, NO_TIPS_YET, "2026-12-21").tip?.id).toBe("boxes");
  });

  it("starts again from unreadable saved text", () => {
    expect(readTipState("{nope")).toEqual(NO_TIPS_YET);
    expect(readTipState('{"muted":null,"seen":"x","today":5}')).toEqual(NO_TIPS_YET);
  });
});
