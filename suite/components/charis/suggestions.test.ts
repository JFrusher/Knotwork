import { expect, test } from "vitest";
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
  expect(nextMessage("Who's still without a table?", [], "/seating")).toBeNull();
});

test("walks back through what was sent and stops at both ends", () => {
  const sent = ["a", "b"];
  expect(walk(sent, 0, "up")).toBe(1);
  expect(walk(sent, 1, "up")).toBe(2);
  expect(walk(sent, 2, "up")).toBe(2);
  expect(walk(sent, 1, "down")).toBe(0);
  expect(walk(sent, 0, "down")).toBe(0);
});
