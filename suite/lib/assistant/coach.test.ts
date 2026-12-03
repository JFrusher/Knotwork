import { describe, expect, it } from "vitest";
import { clock, coach, spokenSeconds } from "./coach";

describe("the speech coach", () => {
  it("measures pace and counts fillers, the longest first so none is counted twice", () => {
    const said = "um so you know I met Sam at uni and like you know it was um love at first sight".split(" ");
    const c = coach(said.join(" "), 6);
    expect(c.words).toBe(said.length);
    expect(c.pace).toBe(200);
    expect(c.fillers).toEqual([
      ["you know", 2],
      ["um", 2],
      ["like", 1],
    ]);
    expect(c.notes[0]).toContain("200 words a minute is quick");
    expect(c.notes.at(-1)).toContain("5 filler words, mostly “you know”");
  });

  it("says when it is just right, and when it heard nothing", () => {
    const words = Array.from({ length: 560 }, () => "lovely").join(" ");
    expect(coach(words, 240).notes).toEqual(["Good pace and a good length. Say it like that on the day."]);
    expect(coach("", 30).notes[0]).toContain("didn't catch any words");
  });

  it("tells the time as a speech is timed", () => {
    expect(clock(125)).toBe("2:05");
    expect(spokenSeconds(Array.from({ length: 280 }, () => "w").join(" "))).toBe(120);
  });
});
