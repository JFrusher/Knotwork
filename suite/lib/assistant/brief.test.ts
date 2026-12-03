import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { brief } from "./brief";

const example = migrate(JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")));
const wedding = (extra: Record<string, unknown>) => migrate({ ...emptyKnotwork(), ...extra });

describe("the brief", () => {
  it("counts down, then says what needs doing, with no names in what it asks", () => {
    const { headline, moments } = brief(example, "2028-04-15");
    expect(headline).toBe("47 days to go.");
    expect(moments.length).toBeLessThanOrEqual(3);
    expect(moments.map((m) => m.skill)).toContain("seating");
    for (const moment of moments) expect(moment.ask).not.toMatch(/Zainab|Thistlewood/);
  });

  it("leads with good news when there is some", () => {
    const { moments } = brief(
      wedding({
        event: { ...emptyKnotwork().event, date: "2027-06-12" },
        guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" }, b: { id: "b", firstName: "Bea", rsvpStatus: "pending" } },
      }),
      "2027-03-04",
    );
    expect(moments[0]).toMatchObject({ tone: "celebrate", text: "100 days. A milestone worth a moment." });
    expect(moments[1]).toMatchObject({ tone: "nudge", text: "1 guest yet to reply.", skill: "chase" });
  });

  it("on the day, offers the run of the day and nothing else", () => {
    const { headline, moments } = brief(wedding({ event: { ...emptyKnotwork().event, date: "2027-06-12" } }), "2027-06-12");
    expect(headline).toBe("Today's the day.");
    expect(moments.map((m) => m.skill)).toEqual(["day"]);
  });
});
