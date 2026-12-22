import { expect, it } from "vitest";
import { HISTORY_CHARS, HISTORY_MESSAGES, herTurn, herWords, lastFew, recoded, standing, unechoed, withEarlier } from "./useCharis";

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

it("keeps the styles she offered in her words, for \"the second, but softer\"", () => {
  const tag = '[[style:{"colours":"sage","lettering":"elegant","layout":"modern","why":"Soft."}|{"colours":"own","lettering":"bold","layout":"script","why":"Grand."}]]';
  const told = herWords(`Two to try.\n${tag}`);
  expect(told).toBe("Two to try.\n(Styles offered, as colours, lettering, layout: sage elegant modern; own bold script.)");
  expect(unechoed(told).trim()).toBe("Two to try.");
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

it("keeps what fell out of the history in brief: their aim, their latest words and what they pressed", () => {
  const user = (content: string) => ({ role: "user" as const, content });
  const her = (content: string) => ({ role: "assistant" as const, content });
  const dropped = [
    user("Tonight only the music, please"),
    her("Lovely.\n(They pressed it: Ticked off 1 task: Book the band.)"),
    user("two"),
    user("three"),
    user("four"),
    user("five"),
  ];
  const kept = [her("Next is the first dance."), user("What's next?")];
  const sent = withEarlier(kept, dropped);
  expect(sent).toHaveLength(2);
  expect(sent[0]).toBe(kept[0]);
  expect(sent[1]!.content).toBe(
    "What's next?\n\n(Earlier in this conversation, before the messages above: they said “Tonight only the music, please” … “three” “four” “five”; they pressed: Ticked off 1 task: Book the band)",
  );
  // Nothing dropped, nothing added; and never past what one message may hold.
  expect(withEarlier(kept, [])).toBe(kept);
  expect(withEarlier([user("x".repeat(3900))], [user("y".repeat(200))])[0]!.content.length).toBeLessThanOrEqual(4000);
});

it("takes out the app's notes when she copies them into an answer", () => {
  expect(unechoed("Next is the ceremony music.\n\n(Offered to tick off: Pick the ceremony music)\nDone.")).toBe("Next is the ceremony music.\n\n\nDone.");
  expect(herWords("Well done.\n(They pressed it: Ticked off 1 task: X.)")).toBe("Well done.");
  // Her own brackets stay.
  expect(unechoed("Choose the venue (the barn or the hall).")).toBe("Choose the venue (the barn or the hall).");
});

it("tells her what they pressed only while it stands: undone from anywhere, it is not said", () => {
  const step = { raw: {}, label: "Charis: ticked off 1 task", at: 1 };
  const turn = { id: 1, role: "assistant" as const, text: "Well done.", did: "Ticked off 1 task: Book the band", didStep: step };
  expect(standing(turn, [step])).toBe(turn);
  expect(standing(turn, []).did).toBeUndefined();
  // Copied, not changed: nothing to undo, so it stands.
  const copied = { ...turn, didStep: undefined };
  expect(standing(copied, [])).toBe(copied);
});
