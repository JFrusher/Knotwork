import { expect, test } from "vitest";
import { systemPrompt } from "./prompt";

test("she speaks to a planner as their assistant, and to the couple as before", () => {
  expect(systemPrompt("talk", "{}", true)).toContain("assistant to a professional wedding planner");
  expect(systemPrompt("talk", "{}", true)).not.toContain("the couple's wedding planner and their friend");
  expect(systemPrompt("talk", "{}")).toContain("the couple's wedding planner and their friend");
});
