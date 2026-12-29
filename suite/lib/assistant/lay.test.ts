import { expect, it } from "vitest";
import { emptyKnotwork, type Knotwork } from "@jfrusher/knotwork";
import { readTableSetups } from "@/lib/model/slices";
import { withTool } from "@/lib/model/toolbox";
import { assistantContext } from "./context";
import { tableKey } from "./lay";
import { focus } from "./skills";
import { offers, planAction } from "./actions";
import { offerGuard } from "./harness";

const table = (id: string, label: string) => ({ id, label, type: "round", capacity: 8, x: 0, y: 0, rotation: 0, seats: [] });

function wedding(on = true): Knotwork {
  const doc = emptyKnotwork();
  const tables = { a: table("a", "Table 1"), b: table("b", "Table 2"), k: table("k", "Kids") };
  const filled = { ...doc, seating: { ...doc.seating, tables } } as unknown as Knotwork;
  return on ? { ...filled, tools: withTool(filled, "tables", true) } as unknown as Knotwork : filled;
}

const laid = (doc: Knotwork, lays: Array<[string, string]>, leave: string[] = []): Knotwork => {
  const plan = planAction("lay-tables", doc, { lays, leave });
  if (!plan || plan.kind !== "write") throw new Error("nothing to lay");
  return { ...doc, ...Object.fromEntries(plan.slices(doc)) } as Knotwork;
};

const sentFor = (doc: Knotwork) => assistantContext(doc, doc, "2027-01-01");

const FORMAL = "Formal";

/** Each setup's tables, by its name. */
const ways = (doc: Knotwork) => Object.fromEntries(readTableSetups(doc).setups.map(({ name, tableIds }) => [name, [...tableIds].sort()]));

it("lays every table one way, but for the table named after it", () => {
  const doc = laid(wedding(), [["formal", ""], ["simple", "k"]]);
  expect(ways(doc)).toEqual({ [FORMAL]: ["a", "b"], Simple: ["k"] });
});

it("leaves the tables they unticked, and writes nothing but the table setups", () => {
  const doc = wedding();
  const plan = planAction("lay-tables", doc, { lays: [["formal", ""]], leave: ["b"] });
  if (plan?.kind !== "write") throw new Error("nothing to lay");
  expect(plan.slices(doc).map(([key]) => key)).toEqual(["tableSetups"]);
  expect(ways(laid(doc, [["formal", ""]], ["b"]))).toEqual({ [FORMAL]: ["a", "k"] });
});

it("moves a table to a setup they already have, and has nothing to do for one laid so", () => {
  const doc = laid(wedding(), [["formal", ""], ["simple", "k"]]);
  const simple = readTableSetups(doc).setups.find(({ name }) => name === "Simple")!.id;
  expect(ways(laid(doc, [[simple, "a"]]))).toEqual({ [FORMAL]: ["b"], Simple: ["a", "k"] });
  expect(planAction("lay-tables", doc, { lays: [[simple, "k"]] })).toBeNull();
});

it("is neither told of nor offered until the wedding has the Tables tool", () => {
  expect(sentFor(wedding(false)).wedding.laid).toBeNull();
  expect(offers(wedding(false)).map(({ id }) => id)).not.toContain("lay-tables");
  expect(offers(wedding()).map(({ id }) => id)).toContain("lay-tables");
  expect(planAction("lay-tables", wedding(false), { lays: [["formal", ""]] })).toBeNull();
});

it("sends what is on a table with a phone number typed in it taken out", () => {
  const doc = laid(wedding(), [["formal", ""]]);
  const setups = readTableSetups(doc).setups.map((setup) => ({ ...setup, name: "Ask Jo on 07700 900123" }));
  const sent = sentFor({ ...doc, tableSetups: { ...readTableSetups(doc), setups } } as Knotwork);
  expect(JSON.stringify(sent.wedding.laid)).not.toContain("900123");
  expect(sent.wedding.laid!.setups[0]!.tables).toEqual(["Kids", "Table 1", "Table 2"]);
  expect(sent.ids["T1"]).toBe(setups[0]!.id);
});

it("lets through only a card and an offer that name a real way and a real table", async () => {
  const { wedding: sent } = sentFor(laid(wedding(), [["formal", ""]]));
  const said = "[[show:setup:T1]] [[show:setup:T9]] [[action:lay-tables|simple|T1>Table 1]] [[action:lay-tables|formal|simple>Table 99]]";
  const chunks = new ReadableStream<string>({ start: (c) => (c.enqueue(said), c.close()) });
  const text = await new Response(chunks.pipeThrough(offerGuard({ ...sent, actions: [{ id: "lay-tables", does: "" }] } as never)).pipeThrough(new TextEncoderStream())).text();
  expect(text.replace(/\s+/g, " ").trim()).toBe("[[show:setup:T1]] [[action:lay-tables|simple|T1>Table 1]]");
});

it("finds a table named after a guest again by the label it was sent under", () => {
  const doc = wedding();
  const guest = { id: "g", firstName: "Priya", lastName: "Shah" };
  const named = { ...doc, guests: { g: guest }, seating: { ...doc.seating, tables: { a: table("a", "Priya's table") } } } as unknown as Knotwork;
  const { wedding: sent, ids } = sentFor(laid(named, [["formal", ""]]));
  const label = sent.laid!.setups[0]!.tables[0]!;
  expect(label).not.toContain("Priya");
  expect(ids[tableKey(label)]).toBe("a");
});

it("uses the setup they made from a ready-made one when asked for it again", () => {
  const twice = laid(laid(wedding(), [["formal", "a"]]), [["formal", ""]]);
  expect(Object.values(ways(twice))).toEqual([["a", "b", "k"]]);
});

it("lays both of two tables with one label", () => {
  const doc = wedding();
  const named = { ...doc, seating: { ...doc.seating, tables: { a: table("a", "Kids"), b: table("b", "Kids") } } } as unknown as Knotwork;
  const { ids } = sentFor(named);
  expect(Object.values(ways(laid(named, [["formal", ids[tableKey("Kids")]!]])))).toEqual([["a", "b"]]);
});

it("offers to lay tables only to a skill that is sent the ways", () => {
  const { wedding: sent } = sentFor(wedding());
  const offered = (skill: "laying" | "do") => (focus(sent, skill)["actions"] as Array<{ id: string }>).map(({ id }) => id);
  expect(offered("do")).not.toContain("lay-tables");
});
