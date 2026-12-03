import { expect, it } from "vitest";
import { HISTORY_CHARS, lastFew } from "./useCharis";

it("sends the newest messages that fit, and the question always", () => {
  const long = "x".repeat(HISTORY_CHARS / 2);
  const said = [{ content: "first" }, { content: long }, { content: "" }, { content: long }, { content: "the question" }];
  expect(lastFew(said)).toEqual([{ content: long }, { content: "the question" }]);
  const huge = { content: "y".repeat(HISTORY_CHARS * 2) };
  expect(lastFew([{ content: "before" }, huge])).toEqual([huge]);
});
