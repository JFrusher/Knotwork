import { expect, test } from "vitest";
import { nextIn } from "@/lib/assistant/next";
import { nextMessage, suggestionsFor, walk } from "./suggestions";

test("offers the page's first question, then the next once it has been asked", () => {
  const [first, second] = suggestionsFor("/seating");
  expect(nextMessage("", [], "/seating")).toBe(first);
  expect(nextMessage("", [first!], "/seating")).toBe(second);
  expect(nextMessage("", [first!.toUpperCase()], "/seating")).toBe(second);
});

test("completes what is being typed, and offers nothing it does not begin", () => {
  expect(nextMessage("who's still", [], "/seating")).toBe("Who's still without a table?");
  expect(nextMessage("zzz", [], "/seating")).toBeNull();
  expect(nextMessage(" ", [], "/seating")).toBeNull();
  expect(nextMessage("Who's still without a table?", [], "/seating")).toBeNull();
});

test("walks back through what was sent and stops at both ends", () => {
  const sent = ["a", "b"];
  expect(walk(sent, 0, "up")).toBe(1);
  expect(walk(sent, 1, "up")).toBe(2);
  expect(walk(sent, 2, "up")).toBe(2);
  expect(walk(sent, 1, "down")).toBe(0);
  expect(walk(sent, 0, "down")).toBe(0);
  expect(walk([], 2, "down")).toBe(0);
  expect(walk(sent, 4, "down")).toBe(0);
});

test("her own suggestion comes before the page's, unless it was just asked", () => {
  const [first] = suggestionsFor("/seating");
  expect(nextMessage("", [], "/seating", "Who is on Table 2?")).toBe("Who is on Table 2?");
  expect(nextMessage("", ["who is on table 2?"], "/seating", "Who is on Table 2?")).toBe(first);
  expect(nextMessage("who is", [], "/seating", "Who is on Table 2?")).toBe("Who is on Table 2?");
});

test("reads the suggestion out of her answer", () => {
  expect(nextIn("Three tables are full. [[next: Who is on Table 2? ]]")).toBe("Who is on Table 2?");
  expect(nextIn("Three tables are full.")).toBeNull();
});
