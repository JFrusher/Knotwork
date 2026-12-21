import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { newLink } from "./settings";
import { overall } from "./answer";
import { responseKey, rsvpForm } from "./form";

const guest = (id: string, extra: Record<string, unknown> = {}) => ({
  id, firstName: id, lastName: "Test", knownAs: "", email: `${id}@example.test`, rsvpStatus: "pending",
  dietary: "vegan", dietaryRaw: "", entree: "", notes: "secret", side: "", groupId: null, subgroupId: null,
  familyId: null, assignedTableId: null, tags: [], plusOneOf: null, gift: "", thankedOn: "", ...extra,
});
const doc = migrate({ guests: { a: guest("a", { side: "a" }), b: guest("b", { side: "b" }), c: guest("c", { plusOneOf: "a" }) } });

describe("rsvpForm", () => {
  it("lists names and opaque keys only, and leaves plus-ones out", async () => {
    const form = await rsvpForm(doc, newLink("l1"), "key");
    expect(form.people.map((p) => p.name)).toEqual(["a Test", "b Test"]);
    expect(JSON.stringify(form)).not.toMatch(/example\.test|vegan|secret/);
  });
  it("lists only one side's guests for a side link", async () => {
    const link = { ...newLink("l1"), scope: { kind: "side" as const, side: "a" as const } };
    expect((await rsvpForm(doc, link, "key")).people.map((p) => p.name)).toEqual(["a Test"]);
  });
  it("lists nobody on an open link", async () => {
    expect((await rsvpForm(doc, { ...newLink("l1"), mode: "open" }, "key")).people).toEqual([]);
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
  const withEvents = migrate({ guests: { a: guest("a", { side: "a" }), b: guest("b", { side: "b" }), c: guest("c", { side: "b", invitedTo: ["eve"] }) }, rsvp: { events } });

  it("tells each person which events they are invited to: the event's default, or their own ticks", async () => {
    const form = await rsvpForm(withEvents, newLink("l1"), "key");
    expect(form.events.map((e) => e.name)).toEqual(["Ceremony", "Evening"]);
    expect(Object.fromEntries(form.people.map((p) => [p.name, p.events]))).toEqual({ "a Test": ["cer", "eve"], "b Test": ["cer"], "c Test": ["eve"] });
  });
  it("sends no events when the couple set none", async () => {
    const form = await rsvpForm(doc, newLink("l1"), "key");
    expect(form.events).toEqual([]);
    expect(form.people.every((p) => p.events === undefined)).toBe(true);
  });
  it("adds events up: any yes is coming, all no is no, else not sure", () => {
    expect(overall({ cer: "yes", eve: "no" })).toBe("yes");
    expect(overall({ cer: "no", eve: "no" })).toBe("no");
    expect(overall({ cer: "no", eve: "maybe" })).toBe("maybe");
  });
});
