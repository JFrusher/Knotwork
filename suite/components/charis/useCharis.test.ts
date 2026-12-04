import { expect, it } from "vitest";
import { HISTORY_CHARS, HISTORY_MESSAGES, herTurn, herWords, lastFew, recoded } from "./useCharis";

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

it("keeps the conversation when guests come and go, each code found again by who it was", () => {
  const then = { names: { G1: "Ann Lee", G2: "Bo Day", S1: "Petals" }, ids: { G1: "a", G2: "b" } };
  const turns = [
    { id: 1, role: "user" as const, text: "Where is Ann?", coded: "Where is G1?", ...then },
    { id: 2, role: "assistant" as const, text: "G1 is at Table 2 with G2; S1 has the numbers.", ...then },
  ];
  // A new guest first on the list, and Bo gone.
  const now = { names: { G1: "Cy New", G2: "Ann Lee", S1: "Petals" }, ids: { G1: "c", G2: "a" } };
  expect(recoded(turns, now.names, now.ids).map((t) => t.coded ?? t.text)).toEqual([
    "Where is G2?",
    "G2 is at Table 2 with someone no longer in the wedding; S1 has the numbers.",
  ]);
});
