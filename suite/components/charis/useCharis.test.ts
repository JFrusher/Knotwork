import { expect, it } from "vitest";
import { HISTORY_CHARS, HISTORY_MESSAGES, herTurn, herWords, lastFew } from "./useCharis";

it("sends the newest messages that fit, and the question always", () => {
  const long = "x".repeat(HISTORY_CHARS / 2);
  const said = [{ content: "first" }, { content: long }, { content: "" }, { content: long }, { content: "the question" }];
  expect(lastFew(said)).toEqual([{ content: long }, { content: "the question" }]);
  const huge = { content: "y".repeat(HISTORY_CHARS * 2) };
  expect(lastFew([{ content: "before" }, huge])).toEqual([huge]);
});

it("sends no more messages than the server takes, however short", () => {
  const said = Array.from({ length: 50 }, (_, i) => ({ content: `m${i}` }));
  expect(lastFew(said)).toEqual(said.slice(-HISTORY_MESSAGES));
});

it("keeps a plan's tasks in her words, and leaves her other cards out", () => {
  expect(herWords("Here is a plan. [[show:money]]\n[[action:add-tasks|Book the florist>2027-01-10|Order the cake>2027-02-01]]")).toBe(
    "Here is a plan.\n(The tasks offered: Book the florist by 2027-01-10; Order the cake by 2027-02-01.)",
  );
});

it("tells her what they did with her offer, people as codes", () => {
  const people = { find: (text: string) => (text.includes("Ann") ? [{ start: text.indexOf("Ann"), end: text.indexOf("Ann") + 3, key: "ann", codes: ["G1"] }] : []) };
  const turn = { id: 1, role: "assistant" as const, text: "Tick it off? [[action:tick-tasks|Call Ann]]", did: "Ticked off 1 task: Call Ann" };
  expect(herTurn(turn, people as never)).toBe("Tick it off?\n(Offered to tick off: Call Ann.)\n(They pressed it: Ticked off 1 task: Call G1.)");
  expect(herTurn({ ...turn, did: undefined }, people as never)).toBe("Tick it off?\n(Offered to tick off: Call Ann.)");
});
