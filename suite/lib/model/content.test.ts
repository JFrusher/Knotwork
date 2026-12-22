import { expect, test } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { describe, hasContent, summarise, worthKeeping } from "./content";

const empty = emptyKnotwork();

test("an empty wedding has nothing to lose", () => {
  expect(hasContent(summarise(empty))).toBe(false);
});

test("the defaults a tool stores just by being opened are not content", () => {
  // What Timeline, Place cards and Delegation store on a fresh device before
  // anyone types anything — measured in the browser, not assumed.
  const opened = {
    ...empty,
    crew: { teams: [], people: [], jobs: [], budget: null },
    stationery: { version: 2, card: { widthMm: 85 }, rows: [], headers: [] },
  };
  expect(hasContent(summarise(opened))).toBe(false);
});

test.each([
  ["names", { event: { ...empty.event, coupleNames: "Alex & Sam" } }],
  ["a date", { event: { ...empty.event, date: "2027-06-12" } }],
  ["a guest", { guests: { g1: { id: "g1", firstName: "Ann" } } }],
  ["a group shot", { shots: { ...empty.shots, sections: [{ id: "s", name: "Family", shots: [{ id: "x", label: "", members: [], notes: "" }] }] } }],
  ["a crew member", { crew: { teams: [], people: [{ id: "p1", name: "Jo" }], jobs: [], budget: null } }],
  ["a group in the processional", { ceremony: { processional: [{ id: "w1", label: "", members: [] }] } }],
  ["a budget", { crew: { teams: [], people: [], jobs: [], budget: 20000 } }],
  ["a line of the budget's plan", { crew: { teams: [], people: [], jobs: [], budget: null, plan: [{ id: "l1", what: "Venue", amount: 9000 }] } }],
  ["words on the website", { site: { sections: { gifts: { text: "Thank you" } } } }],
  ["a style", { style: { colours: "sage", lettering: "clean", layout: "modern" } }],
  ["a design for the website", { site: { look: "script" } }],
  ["a section taken off the website", { site: { sections: { gifts: { on: false } } } }],
  ["the day shown another way on the website", { site: { sections: { day: { layout: "times" } } } }],
])("%s is content", (_, part) => {
  expect(hasContent(summarise({ ...empty, ...part }))).toBe(true);
});

test("a wedding is described by its names and what is in it", () => {
  const raw = {
    ...empty,
    event: { ...empty.event, coupleNames: "Alex & Sam" },
    guests: { g1: { id: "g1", firstName: "Ann" }, g2: { id: "g2", firstName: "Bo" } },
  };
  expect(describe(summarise(raw))).toBe("Alex & Sam — 2 guests");
  expect(describe(summarise(empty))).toBe("A wedding with no names yet");
});


test("ten things typed in, in any tools, are worth keeping; names alone are not", () => {
  const guests = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`g${i}`, { id: `g${i}`, firstName: "Ann" }]));
  const named = { ...empty.event, coupleNames: "Alex & Sam", date: "2027-06-12", venueName: "The Barn" };
  expect(worthKeeping(summarise({ ...empty, event: named, guests: guests(9) }))).toBe(false);
  expect(worthKeeping(summarise({ ...empty, guests: guests(10) }))).toBe(true);
  const budget = { teams: [], people: [], jobs: [], budget: 20000, plan: [] };
  expect(worthKeeping(summarise({ ...empty, guests: guests(9), crew: budget }))).toBe(true);
});
