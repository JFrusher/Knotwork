import { emptyKnotwork, knotworkSchema, migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { newLink, readRsvp, repliesOf, withEvents, withLink, withoutLink, withQuestions } from "./settings";

test("a wedding with no RSVP slice reads as no links, and an old file loads with the slice added", () => {
  expect(readRsvp(emptyKnotwork()).links).toEqual({});
  expect(migrate({ kind: "knotwork", version: 1, guests: {} }).rsvp).toEqual({});
});

test("a new link asks about diet and a message, allows no plus-ones, and waits for the couple to check answers", () => {
  expect(newLink("work")).toMatchObject({
    id: "work",
    scope: { kind: "all" },
    mode: "named",
    apply: "check",
    acceptsLate: false,
    fields: { diet: true, message: true, cantSay: true, entree: false },
    plusOnes: { allowed: 0, named: "later" },
    adultsOnly: false,
  });
});

test("a link is read as far as it makes sense: bad fields take their default, a link that is not an object is left out", () => {
  const doc = knotworkSchema.parse({
    rsvp: {
      links: {
        work: { mode: "wide-open", apply: 7, closesAt: null, plusOnes: { allowed: -3 }, scope: { kind: "group", id: "g1" }, name: "Work" },
        broken: "nope",
      },
    },
  });
  const { links } = readRsvp(doc);
  expect(Object.keys(links)).toEqual(["work"]);
  expect(links["work"]).toMatchObject({ name: "Work", mode: "named", apply: "check", closesAt: null, plusOnes: { allowed: 0 }, scope: { kind: "group", id: "g1" } });
});

test("a link is never widened or reopened by a bad value: with an unreadable scope or deadline it is left out", () => {
  const doc = knotworkSchema.parse({
    rsvp: {
      links: {
        household: { scope: { kind: "household" }, closesAt: null },
        newer: { scope: { kind: "table", id: "t1" }, closesAt: null },
        dateOnly: { scope: { kind: "all" }, closesAt: "2026-12-31" },
        missing: { scope: { kind: "all" } },
        fine: { scope: { kind: "side", side: "a" }, closesAt: "2026-12-31T18:00:00+00:00" },
      },
    },
  });
  expect(Object.keys(readRsvp(doc).links)).toEqual(["fine"]);
});

test("a link called __proto__ is an entry like any other", () => {
  const raw = JSON.parse('{"rsvp":{"links":{"__proto__":{"scope":{"kind":"all"},"closesAt":null,"mode":"open"}}}}') as unknown;
  const { links } = readRsvp(knotworkSchema.parse(raw));
  expect(Object.keys(links)).toEqual(["__proto__"]);
  expect(Object.getPrototypeOf(links)).toBe(Object.prototype);
});

test("setting or removing a link keeps every other key in the slice, known or not", () => {
  const slice = { links: { a: { ...newLink("a"), futureField: 1 } }, events: { dinner: { name: "Dinner" } }, somethingNew: true };
  const set = withLink(slice, newLink("b"));
  expect(set).toMatchObject({ events: { dinner: { name: "Dinner" } }, somethingNew: true });
  expect(Object.keys(set["links"] as object)).toEqual(["a", "b"]);
  expect((set["links"] as Record<string, unknown>)["a"]).toMatchObject({ futureField: 1 });

  const removed = withoutLink(set, "a");
  expect(removed).toMatchObject({ events: { dinner: { name: "Dinner" } }, somethingNew: true });
  expect(Object.keys(removed["links"] as object)).toEqual(["b"]);
  expect(withLink(undefined, newLink("c"))).toEqual({ links: { c: newLink("c") } });
});

test("a link's own unknown fields survive being read", () => {
  const doc = knotworkSchema.parse({ rsvp: { links: { a: { id: "a", scope: { kind: "all" }, closesAt: null, futureField: "kept" } } } });
  expect(readRsvp(doc).links["a"]).toMatchObject({ futureField: "kept" });
});

test("a guest's online answers read back in the couple's own words", () => {
  const doc = migrate({ rsvp: withQuestions(withEvents({}, [{ id: "e1", name: "Ceremony", when: "", invited: { kind: "everyone" } }] as never), [{ id: "q1", text: "Song request", help: "", type: "text", options: [], required: false, for: { kind: "everyone" } }] as never) });
  expect(repliesOf(doc, { rsvpEvents: { e1: "yes", gone: "no" }, rsvpAnswers: { q1: "Dancing Queen", other: "x" } })).toEqual(["Ceremony: coming", "Song request: Dancing Queen"]);
});
