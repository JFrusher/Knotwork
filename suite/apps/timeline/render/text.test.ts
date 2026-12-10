import { describe, expect, it } from "vitest";
import type { Block } from "../core/model/types";
import type { ResolvedBlock } from "../core/schedule/resolve";
import { timelineText } from "./text";

const block = (id: string, label: string, lane: string, durationMin: number, location = ""): Block => ({
  id,
  label,
  lane,
  durationMin,
  anchorMin: null,
  gapMin: 0,
  bufferMin: 0,
  tags: [],
  location,
  notes: "",
  outputs: ["run-sheet"],
});

const resolved = (id: string, startMin: number, contentEndMin: number): ResolvedBlock => ({
  id,
  lane: "Main day",
  laneIndex: 0,
  startMin,
  contentEndMin,
  endMin: contentEndMin,
  anchored: true,
  squeezedMin: 0,
});

describe("timelineText", () => {
  it("copies blocks in chronological order with resolved times, durations, lanes, and locations", () => {
    const blocks = [
      block("later", "Dinner", "Reception", 90, "Barn"),
      block("moment", "Rings", "Main day", 0),
      block("first", "Getting ready", "Morning", 60, "Suite"),
    ];

    expect(
      timelineText("Alex & Sam", blocks, [
        resolved("later", 1200, 1290),
        resolved("moment", 795, 795),
        resolved("first", 420, 480),
      ]),
    ).toBe(
      [
        "The day — Alex & Sam",
        "",
        "07:00  Getting ready (1h) — Morning · Suite",
        "13:15  Rings — Main day",
        "20:00  Dinner (1h 30m) — Reception · Barn",
      ].join("\n"),
    );
  });

  it("preserves stable order for simultaneous events and formats next-day times", () => {
    expect(
      timelineText(
        "",
        [block("one", "First", "A", 0), block("two", "Second", "B", 15)],
        [resolved("one", 1500, 1500), resolved("two", 1500, 1515)],
      ),
    ).toBe(["The day", "", "01:00 +1  First — A", "01:00 +1  Second (15m) — B"].join("\n"));
  });

  it("returns a heading when the day has no resolved blocks", () => {
    expect(timelineText("", [], [])).toBe("The day");
  });
});
