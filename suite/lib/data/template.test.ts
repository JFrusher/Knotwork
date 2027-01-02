import { emptyKnotwork } from "@jfrusher/knotwork";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { readSuite } from "@/apps/stationery/state/sliceBridge";
import { readCrew, readQuotes, readGuests, readSeating, readTimeline } from "@/lib/model/slices";
import { toTemplate } from "./template";

const raw = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")) as Record<string, unknown>;
const before = migrate(raw);
const after = toTemplate(raw);
const text = JSON.stringify(after);

describe("toTemplate", () => {
  it("takes every person out", () => {
    expect(Object.keys(readGuests(after))).toEqual([]);
    for (const guest of Object.values(readGuests(before))) expect(text).not.toContain(`${guest.firstName} ${guest.lastName}`);
    for (const person of readCrew(before).people) expect(text).not.toContain(person.name);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    expect(readCrew(after).teams.every((team) => !team.phone && team.cost === null)).toBe(true);
    expect(Object.values(readSeating(after).tables).every((table) => table.assignedGuestIds.every((id) => id === null))).toBe(true);
  });

  it("takes out the suppliers named in Timeline, and the couple", () => {
    const { tagDetails } = readTimeline(before);
    expect(tagDetails.length).toBeGreaterThan(0);
    for (const { displayName, phone } of tagDetails) for (const said of [displayName, phone]) if (said) expect(JSON.stringify([after.timeline, after.day])).not.toContain(said);
    for (const team of before.day!.teams) if (team.phone) expect(text).not.toContain(team.phone);
    expect(text).not.toContain((raw["timeline"] as { day: { coupleNames: string } }).day.coupleNames);
    expect(readTimeline(after).tagDetails.map((detail) => detail.tag)).toEqual(tagDetails.map((detail) => detail.tag));
  });

  it("keeps the curfew, and the lanes and tags of a day with nothing in it yet", () => {
    const timeline = { day: { curfewMin: 1440 }, lanes: ["Barn"], blocks: [], tagDetails: [{ tag: "florist", phone: "01632 960000", arrivalMin: 600 }] };
    const made = readTimeline(toTemplate({ timeline }));
    expect(made.day.curfewMin).toBe(1440);
    expect(made.lanes).toEqual(["Barn"]);
    expect(made.tagDetails).toMatchObject([{ tag: "florist", phone: "", arrivalMin: 600 }]);
  });

  it("takes out what was retyped on one guest's card, and keeps the design", () => {
    const stationery = raw["stationery"] as { pieces: Array<Record<string, unknown> & { template: object }> };
    const [piece] = stationery.pieces;
    const retyped = { ...stationery, pieces: [{ ...piece, template: { ...piece!.template, overrides: { g1: { name: { text: "Aunt Zelda" } } } } }] };
    const made = toTemplate({ ...raw, stationery: retyped });
    expect(JSON.stringify(made)).not.toContain("Aunt Zelda");
    const { suite, problem } = readSuite({ raw: made, doc: made });
    expect(problem).toBeNull();
    expect(suite.pieces.map((p) => [p.id, p.template.elements])).toEqual(readSuite({ raw, doc: before }).suite.pieces.map((p) => [p.id, p.template.elements]));
  });

  it("takes out the welcome and thanks on the order of service", () => {
    const guestCopy = { welcome: "Hello from Zelda", thanks: "Thank you, Zelda" };
    expect(JSON.stringify(toTemplate({ ...raw, ceremony: { ...(raw["ceremony"] as object), guestCopy } }))).not.toContain("Zelda");
  });

  it("keeps the style's colours, lettering and layout, and nothing else in it", () => {
    const style = { colours: { main: "#112233", second: "#445566" }, lettering: "flowing", layout: "modern", note: "Zelda's pick" };
    expect(toTemplate({ ...raw, style }).style).toEqual({ colours: style.colours, lettering: "flowing", layout: "modern" });
  });

  it("takes the website's words out", () => {
    const site = { look: "script", sections: { story: { on: true, text: "We met in a queue." } } };
    expect(toTemplate({ ...raw, site }).site).toEqual({});
  });

  it("starts every supplier's link extras off again", () => {
    const crew = raw["crew"] as { teams: object[] };
    const ticked = toTemplate({ ...raw, crew: { ...crew, teams: crew.teams.map((team) => ({ ...team, shares: ["numbers", "day"], sheetNote: "Use the side gate" })) } });
    expect(readCrew(ticked).teams.map((team) => team.sheetNote)).toEqual(readCrew(before).teams.map(() => ""));
    expect(readCrew(ticked).teams.map((team) => team.shares)).toEqual(readCrew(before).teams.map(() => []));
  });

  it("carries no quotes: they name suppliers and their prices", () => {
    expect(readQuotes(toTemplate({ ...raw, quotes: { items: [{ id: "q1", supplier: "Fern", lines: [] }] } }))).toEqual([]);
  });

  it("keeps the plan", () => {
    expect(readTimeline(after).blocks.length).toBe(readTimeline(before).blocks.length);
    expect(Object.keys(readSeating(after).tables)).toEqual(Object.keys(readSeating(before).tables));
    expect(readCrew(after).jobs.length).toBe(readCrew(before).jobs.length);
  });
});

it("keeps a second sitting's room and tables, with nobody at them", () => {
  const sittings = { sittings: [{ id: "s1", name: "Dinner", tables: { a: { id: "a", seatMode: "seat", assignedGuestIds: ["ada"] } }, pins: { ada: "a" }, snapshots: [{ meta: { coupleNames: "Ada & Grace" } }] }] };
  const template = toTemplate({ ...emptyKnotwork(), guests: { ada: { id: "ada" } }, sittings });
  expect(template.sittings).toEqual({ sittings: [{ id: "s1", name: "Dinner", tables: { a: { id: "a", seatMode: "seat", assignedGuestIds: [null] } }, pins: {}, snapshots: [] }] });
});
