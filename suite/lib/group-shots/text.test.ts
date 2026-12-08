import { describe, expect, it } from "vitest";
import type { Event as WeddingEvent } from "@jfrusher/knotwork";
import { emptyCast, emptySeating } from "@/lib/model/slices";
import type { CastSlice, Shots } from "@/lib/model/types";
import { shotListText } from "./text";

const event: Pick<WeddingEvent, "coupleNames" | "partners"> = {
  coupleNames: "Alex & Sam",
  partners: ["Alex", "Sam"],
};

const cast: CastSlice = { roles: emptyCast(), customRoles: [] };

describe("shotListText", () => {
  it("copies ordered sections, globally numbered shots, resolved names, and notes", () => {
    const shots: Shots = {
      sections: [
        {
          id: "s1",
          name: "The couple",
          shots: [
            {
              id: "sh1",
              label: "Together",
              members: [{ kind: "text", ref: "Alex and Sam" }],
              notes: "Ask the photographer first",
            },
          ],
        },
        {
          id: "s2",
          name: "Family",
          shots: [
            {
              id: "sh2",
              label: "With grandparents",
              members: [],
              notes: "",
            },
          ],
        },
      ],
    };

    expect(shotListText(shots, {}, emptySeating(), cast, event)).toBe(
      [
        "Group shots — Alex & Sam",
        "",
        "The couple",
        "1. Together — Alex and Sam",
        "   Notes: Ask the photographer first",
        "",
        "Family",
        "2. With grandparents",
      ].join("\n"),
    );
  });

  it("keeps an empty list useful and omits the couple name when it is unset", () => {
    expect(shotListText({ sections: [] }, {}, emptySeating(), cast, { coupleNames: "", partners: ["", ""] })).toBe(
      "Group shots",
    );
  });
});
