import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { newLink, withSecret } from "./settings";
import { overall } from "./answer";
import { responseKey, rsvpForm } from "./form";

const guest = (id: string, extra: Record<string, unknown> = {}) => ({
  id, firstName: id, lastName: "Test", knownAs: "", email: `${id}@example.test`, rsvpStatus: "pending",
  dietary: "vegan", dietaryRaw: "", entree: "", notes: "secret", side: "", groupId: null, subgroupId: null,
  familyId: null, assignedTableId: null, tags: [], plusOneOf: null, gift: "", thankedOn: "", ...extra,
});
const doc = migrate({ guests: { a: guest("a", { side: "a" }), b: guest("b", { side: "b" }), c: guest("c", { plusOneOf: "a" }) }, rsvp: withSecret({}) });

describe("rsvpForm", () => {
  it("lists names and opaque keys only, and leaves plus-ones out", async () => {
    const form = await rsvpForm(doc, newLink("l1"));
    expect(form.people.map((p) => p.name)).toEqual(["a Test", "b Test"]);
    expect(JSON.stringify(form)).not.toMatch(/example\.test|vegan|secret/);
  });
  it("lists only one side's guests for a side link", async () => {
    const link = { ...newLink("l1"), scope: { kind: "side" as const, side: "a" as const } };
    expect((await rsvpForm(doc, link)).people.map((p) => p.name)).toEqual(["a Test"]);
  });
  it("lists nobody on an open link", async () => {
    expect((await rsvpForm(doc, { ...newLink("l1"), mode: "open" })).people).toEqual([]);
  });
  it("gives one guest the same key every time, and another guest another", async () => {
    expect(await responseKey("k", "a")).toBe(await responseKey("k", "a"));
    expect(await responseKey("k", "a")).not.toBe(await responseKey("k", "b"));
    expect(await responseKey("k", "a")).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});

describe("events", () => {
  const events = [
    { id: "cer", name: "Ceremony", when: "2pm", invited: { kind: "all" } },
    { id: "eve", name: "Evening", when: "7pm", invited: { kind: "side", side: "a" } },
  ];
  const withEvents = migrate({ guests: { a: guest("a", { side: "a" }), b: guest("b", { side: "b" }), c: guest("c", { side: "b", invitedTo: ["eve"] }) }, rsvp: withSecret({ events }) });

  it("tells each person which events they are invited to: the event's default, or their own ticks", async () => {
    const form = await rsvpForm(withEvents, newLink("l1"));
    expect(form.events.map((e) => e.name)).toEqual(["Ceremony", "Evening"]);
    expect(Object.fromEntries(form.people.map((p) => [p.name, p.events]))).toEqual({ "a Test": ["cer", "eve"], "b Test": ["cer"], "c Test": ["eve"] });
  });
  it("sends no events when the couple set none", async () => {
    const form = await rsvpForm(doc, newLink("l1"));
    expect(form.events).toEqual([]);
    expect(form.people.every((p) => p.events === undefined)).toBe(true);
  });
  it("adds events up: any yes is coming, all no is no, else not sure", () => {
    expect(overall({ cer: "yes", eve: "no" })).toBe("yes");
    expect(overall({ cer: "no", eve: "no" })).toBe("no");
    expect(overall({ cer: "no", eve: "maybe" })).toBe("maybe");
  });
});

describe("questions", () => {
  const questions = [
    { id: "song", text: "A song?", type: "text", for: { kind: "all" } },
    { id: "bus", text: "Coming on the coach?", type: "yesno", for: { kind: "side", side: "a" } },
  ];
  const asked = migrate({ guests: { a: guest("a", { side: "a" }), b: guest("b", { side: "b" }) }, rsvp: withSecret({ questions }) });

  it("sends the questions, and which are asked of whom, without the groups they lead to", async () => {
    const withGroups = migrate({ guests: {}, rsvp: withSecret({ questions: [{ id: "q", text: "How do you know us?", type: "one", options: ["School", "Work"], groups: { School: "g1" } }] }) });
    const form = await rsvpForm(withGroups, newLink("l1"));
    expect(form.questions[0]).toMatchObject({ id: "q", everyone: true, options: ["School", "Work"] });
    expect(JSON.stringify(form)).not.toContain("g1");
    const people = (await rsvpForm(asked, newLink("l1"))).people;
    expect(Object.fromEntries(people.map((p) => [p.name, p.questions]))).toEqual({ "a Test": ["song", "bus"], "b Test": ["song"] });
  });
  it("asks no more than ten, and drops one that cannot be read", async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ id: `q${i}`, text: `Q${i}`, type: "text" }));
    const form = await rsvpForm(migrate({ guests: {}, rsvp: withSecret({ questions: [...many, { id: "", text: "" }] }) }), newLink("l1"));
    expect(form.questions).toHaveLength(10);
  });
});

describe("households", () => {
  it("marks each person with their household, so a personal link can open straight to it", async () => {
    const homes = migrate({ guests: { a: guest("a", { familyId: "f1" }), b: guest("b", { familyId: "f1" }), c: guest("c") }, rsvp: withSecret({}) });
    const people = (await rsvpForm(homes, newLink("l1"))).people;
    expect(Object.fromEntries(people.map((p) => [p.name, p.household]))).toEqual({ "a Test": "f1", "b Test": "f1", "c Test": undefined });
  });
});

describe("telling people apart", () => {
  const twins = migrate({
    guests: {
      a: guest("a", { firstName: "Sam", lastName: "Smith", familyId: "f1", side: "a" }),
      j: guest("j", { firstName: "Jo", lastName: "Smith", familyId: "f1" }),
      b: guest("b", { firstName: "Sam", lastName: "Smith", side: "b" }),
      c: guest("c", { firstName: "Cy", lastName: "Other", plusOneAllowed: 2 }),
    },
    rsvp: withSecret({}),
  });
  it("shows who a repeated name is with, else whose side, and nothing for a name used once", async () => {
    const people = (await rsvpForm(twins, newLink("l1"))).people;
    expect(people.filter((p) => p.name === "Sam Smith").map((p) => p.hint).sort()).toEqual(["with Jo", expect.stringContaining("side")].sort());
    expect(people.find((p) => p.name === "Cy Other")?.hint).toBeUndefined();
  });
  it("carries a guest's own plus-one allowance", async () => {
    expect((await rsvpForm(twins, newLink("l1"))).people.find((p) => p.name === "Cy Other")?.plusOnes).toBe(2);
  });
});
