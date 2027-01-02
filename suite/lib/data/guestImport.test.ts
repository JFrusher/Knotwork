import { readFileSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { guestRows, guestsCsv, type GuestRow } from "@/lib/guests/list";
import { readGuests } from "@/lib/model/slices";
import { parseCsv, toCsv } from "./csv";
import { applyImport, guessMapping, guessRsvpMeaning, guessSideMeaning, planImport, rsvpAnswers, sideAnswers } from "./guestImport";
import { newGuest } from "@/lib/model/factories";
import type { Guest } from "@/lib/model/types";

test("quoted fields, embedded newlines and CRLF all survive the parse", () => {
  const table = parseCsv(
    'First Name,Last Name,Notes\r\nCharis,"Smith","two lines\nhere"\r\nAlexander,Wright,""\r\n',
  );
  expect(table.headers).toEqual(["First Name", "Last Name", "Notes"]);
  expect(table.rows).toHaveLength(2);
  expect(table.rows[0]!["Notes"]).toBe("two lines\nhere");
});

test("an unterminated quote is refused rather than swallowing the file", () => {
  expect(() => parseCsv('Name\r\n"Charis\r\nAlexander\r\n')).toThrow(/Unterminated quote/);
});

test("duplicate headers are kept apart instead of overwriting each other", () => {
  const table = parseCsv("Notes,Notes\r\nfrom rsvp,from venue\r\n");
  expect(table.headers).toEqual(["Notes", "Notes (2)"]);
  expect(table.rows[0]).toEqual({ Notes: "from rsvp", "Notes (2)": "from venue" });
});

test("a cell that would execute as a formula is neutralised on the way out", () => {
  expect(toCsv(["Name"], [["=cmd|'/c calc'!A1"]])).toContain("'=cmd");
});

test("the PRD's own sample columns are all recognised", () => {
  const mapping = guessMapping(["First Name", "Last Name", "Table", "Dietary", "Entree"]);
  expect(mapping.firstName).toBe("First Name");
  expect(mapping.lastName).toBe("Last Name");
  expect(mapping.dietary).toBe("Dietary");
  expect(mapping.entree).toBe("Entree");
});

/** Import a CSV onto an existing list, with the RSVP answers read the default way. */
function plan(csv: string, existing: Record<string, Guest> = {}) {
  const table = parseCsv(csv);
  const mapping = guessMapping(table.headers);
  return planImport(table, mapping, { rsvp: guessRsvpMeaning(rsvpAnswers(table, mapping)), side: {} }, existing);
}

test("a name in one column is split into first and last", () => {
  const { added } = plan("Name\r\nEleanor Vane\r\nMadonna\r\n");
  expect(added.map((g) => [g.firstName, g.lastName])).toEqual([
    ["Eleanor", "Vane"],
    ["Madonna", ""],
  ]);
});

test("a spreadsheet with Name, Family, Reply and Food keeps names, replies and diets, and makes the families", () => {
  const result = plan("Name,Family,Reply,Food,Tags\r\nAnn Hart,The Harts,Yes,Vegan,Uni; Choir\r\nBo Hart,The Harts,No,,\r\n");
  expect(result.added.map((g) => [g.firstName, g.lastName, g.rsvpStatus, g.dietary, g.entree, g.tags])).toEqual([
    ["Ann", "Hart", "confirmed", "vegan", "", ["Uni", "Choir"]],
    ["Bo", "Hart", "declined", "", "", []],
  ]);
  const written = applyImport(result, { add: new Set(), remove: new Set() }, {});
  const families = Object.values(written.seating!["families"] as Record<string, { name: string; memberIds: string[] }>);
  expect(families).toHaveLength(1);
  expect(families[0]).toMatchObject({ name: "The Harts", memberIds: result.added.map((g) => g.id) });
});

test("First and Family are the two halves of a name when nothing else is", () => {
  expect(guessMapping(["First Name", "Family"])).toMatchObject({ lastName: "Family", family: null });
  expect(guessMapping(["First Name", "Last Name", "Family"])).toMatchObject({ lastName: "Last Name", family: "Family" });
});

test("a whole name is not lost to a last name beside it", () => {
  const { added } = plan("Full Name,Surname\r\nAnn Hart,Hart\r\n");
  expect(added.map((g) => [g.firstName, g.lastName])).toEqual([["Ann", "Hart"]]);
});

test("Food beside a Dietary column stays the main course", () => {
  expect(guessMapping(["Name", "Food", "Dietary"])).toMatchObject({ dietary: "Dietary", entree: "Food" });
});

test("Food beside a main course is still what they can eat", () => {
  expect(guessMapping(["Name", "Food", "Main course"])).toMatchObject({ dietary: "Food", entree: "Main course" });
});

test("half a name in the whole-name column does not lose the other half", () => {
  const names = (csv: string) => plan(csv).added.map((g) => [g.firstName, g.lastName]);
  expect(names("Name,Surname\r\nAnn,Hart\r\n")).toEqual([["Ann", "Hart"]]);
  expect(names("Name,First Name,Family\r\nAnn Hart,Ann,The Harts\r\n")).toEqual([["Ann", "Hart"]]);
});

test("a household sharing one email is told apart by name", () => {
  const ann = newGuest({ id: "ann", firstName: "Ann", lastName: "Hart", email: "h@example.com", rsvpStatus: "declined" });
  const bo = newGuest({ id: "bo", firstName: "Bo", lastName: "Hart", email: "h@example.com", rsvpStatus: "confirmed" });
  const result = plan("Name,Email,Reply\r\nAnn Hart,h@example.com,No\r\nBo Hart,h@example.com,Yes\r\n", { ann, bo });
  expect(result).toMatchObject({ added: [], updated: [], missing: [], unchanged: 2 });
});

test("our own tags keep their commas, and a spreadsheet's are split on them", () => {
  const tags = (cell: string) => plan(`Name,Tags\r\nAnn,"${cell}"\r\n`).added[0]!.tags;
  expect(tags("RSVP: new, check")).toEqual(["RSVP: new, check"]);
  expect(tags("choir; RSVP: new, check")).toEqual(["choir", "RSVP: new, check"]);
  expect(tags("choir, evening")).toEqual(["choir", "evening"]);
});

test("a family is one household, though only some of its rows say which group", () => {
  const written = applyImport(plan("Name,Family,Group\r\nAnn H,Harts,\r\nBo H,Harts,Uni\r\n"), { add: new Set(), remove: new Set() }, {});
  const families = Object.values(written.seating!["families"] as Record<string, { memberIds: string[] }>);
  expect(families.map((f) => f.memberIds.length)).toEqual([2]);
});

test("a side in words nobody recognises leaves the one already set", () => {
  const ann = newGuest({ id: "ann", firstName: "Ann", side: "a" });
  expect(plan("Name,Side\r\nAnn,Old name’s side\r\n", { ann }).guests["ann"]!.side).toBe("a");
  expect(guessSideMeaning(["Partner two’s side"], { partners: ["Alex", "Sam"] })).toEqual({ "Partner two’s side": "b" });
});

test("a seated guest the file says is not coming leaves their chair", () => {
  const seated = newGuest({ id: "g1", firstName: "Ann", lastName: "Hart", rsvpStatus: "confirmed", assignedTableId: "t1" });
  const result = plan("Name,Reply\r\nAnn Hart,No\r\n", { g1: seated });
  const written = applyImport(result, { add: new Set(), remove: new Set() }, { tables: { t1: { id: "t1", capacity: 8, assignedGuestIds: ["g1"] } } });
  expect(written.guests["g1"]).toMatchObject({ rsvpStatus: "declined", assignedTableId: null });
  expect((written.seating!["tables"] as Record<string, { assignedGuestIds: string[] }>)["t1"]!.assignedGuestIds).toEqual([]);
});

test("our own download imports back: no changes onto the same wedding, and the same list onto an empty one", () => {
  const doc = migrate(JSON.parse(readFileSync(join(process.cwd(), "public/fixtures/example-wedding.knotwork.json"), "utf8")));
  const guests = readGuests(doc);
  const table = parseCsv(guestsCsv(guestRows(doc), doc));
  const mapping = guessMapping(table.headers);
  const meanings = { rsvp: guessRsvpMeaning(rsvpAnswers(table, mapping)), side: guessSideMeaning(sideAnswers(table, mapping), doc.event) };

  const same = planImport(table, mapping, meanings, guests);
  expect(same).toMatchObject({ added: [], updated: [], missing: [], places: [], skipped: 0 });

  const written = applyImport(planImport(table, mapping, meanings, {}), { add: new Set(), remove: new Set() }, {});
  const fresh = guestRows(migrate({ ...written }));
  const facts = (rows: GuestRow[]) =>
    rows.map(({ guest: g, name, dietary, group, family }) => [name, g.knownAs, g.email, g.rsvpStatus, g.side, dietary, g.entree, group, family, g.tags, g.notes].join("|")).sort();
  expect(facts(fresh)).toEqual(facts(guestRows(doc)));
});

test("re-importing an updated list keeps the seating already done", () => {
  const seated = newGuest({ id: "g1", firstName: "Charis", lastName: "Smith", assignedTableId: "t4" });

  const result = plan("First Name,Last Name,Dietary,RSVP\r\nCharis,Smith,Vegetarian,yes\r\n", { g1: seated });

  expect(Object.keys(result.guests)).toEqual(["g1"]);
  expect(result.guests["g1"]).toMatchObject({ dietary: "vegetarian", dietaryRaw: "Vegetarian", rsvpStatus: "confirmed" });
  // The plan on the canvas is the truth. A CSV must never unseat anybody.
  expect(result.guests["g1"]!.assignedTableId).toBe("t4");
  expect(result.updated.map((g) => g.id)).toEqual(["g1"]);
});

test("rows with no name at all are counted rather than invented", () => {
  // A wholly blank line is dropped by the parser; this row has content, just
  // nothing that names anybody — a stray note left in the spreadsheet.
  const result = plan("First Name,Last Name,Notes\r\nCharis,Smith,\r\n,,ask about parking\r\n");
  expect(result.added).toHaveLength(1);
  expect(result.skipped).toBe(1);
});

test("a diet answered 'None' is no requirement, and the answer is kept", () => {
  const { added } = plan("Name,Dietary\r\nPriya Castellanos,None\r\n");
  expect(added[0]).toMatchObject({ dietary: "", dietaryRaw: "None" });
});

test("an email finds someone whatever the file calls them", () => {
  const existing = { g1: newGuest({ id: "g1", firstName: "Liz", lastName: "Hale", email: "liz@example.com" }) };
  const result = plan("Name,Email,RSVP\r\nElizabeth Hale,LIZ@example.com,Yes\r\n", existing);
  expect(result.added).toHaveLength(0);
  // Found by email, so they keep the name the couple gave them.
  expect(result.guests["g1"]).toMatchObject({ firstName: "Liz", rsvpStatus: "confirmed" });
});

test("two people with one name and different emails are two people", () => {
  const existing = { g1: newGuest({ id: "g1", firstName: "Sam", lastName: "Smith", email: "sam@one.com" }) };
  const result = plan("Name,Email\r\nSam Smith,sam@two.com\r\n", existing);
  expect(result.added).toHaveLength(1);
  expect(result.guests["g1"]!.email).toBe("sam@one.com");
});

test("a name two guests share is held back rather than guessed at", () => {
  const existing = {
    a: newGuest({ id: "a", firstName: "Sarah", lastName: "Smith" }),
    b: newGuest({ id: "b", firstName: "Sarah", lastName: "Smith" }),
  };
  const result = plan("Name,Dietary\r\nSarah Smith,Vegan\r\n", existing);
  // Neither Sarah is edited, and a third is not quietly added.
  expect(result.updated).toHaveLength(0);
  expect(result.added).toHaveLength(0);
  expect(result.ambiguous.map((g) => g.firstName)).toEqual(["Sarah"]);
  expect(Object.keys(result.guests)).toEqual(["a", "b"]);
});

test("each row is a person, even when two rows share a name", () => {
  const result = plan("Name\r\nSam Smith\r\nSam Smith\r\n");
  expect(result.added).toHaveLength(2);
});

test("people already on the list and not in the file are listed, not removed", () => {
  const existing = {
    a: newGuest({ id: "a", firstName: "Ann", lastName: "Lee" }),
    b: newGuest({ id: "b", firstName: "Bo", lastName: "Ray" }),
  };
  const result = plan("Name\r\nAnn Lee\r\n", existing);
  expect(result.missing.map((g) => g.id)).toEqual(["b"]);
  expect(Object.keys(result.guests).sort()).toEqual(["a", "b"]);
  expect(result.unchanged).toBe(1);
});

test("an RSVP left blank keeps the answer already recorded", () => {
  const existing = { a: newGuest({ id: "a", firstName: "Ann", lastName: "Lee", rsvpStatus: "confirmed" }) };
  const result = plan("Name,RSVP\r\nAnn Lee,\r\n", existing);
  expect(result.guests["a"]!.rsvpStatus).toBe("confirmed");
});

test("the couple can say what an unfamiliar RSVP answer means", () => {
  const table = parseCsv("Name,Attending\r\nAnn Lee,Joyfully accepts\r\nBo Ray,Regretfully declines\r\n");
  const mapping = guessMapping(table.headers);
  const answers = rsvpAnswers(table, mapping);
  expect(answers).toEqual(["Joyfully accepts", "Regretfully declines"]);
  // Neither is a word the guess knows, so both start as no answer yet…
  const guessed = guessRsvpMeaning(answers);
  expect(Object.values(guessed)).toEqual(["pending", "pending"]);
  // …and what the couple says is what is used.
  const result = planImport(
    table,
    mapping,
    { rsvp: { "Joyfully accepts": "confirmed", "Regretfully declines": "declined" }, side: {} },
    {},
  );
  expect(result.added.map((g) => g.rsvpStatus)).toEqual(["confirmed", "declined"]);
});

test("applying writes the chosen extra people in and the chosen missing ones out", () => {
  const existing = {
    a: newGuest({ id: "a", firstName: "Sarah", lastName: "Smith", assignedTableId: "t1" }),
    b: newGuest({ id: "b", firstName: "Sarah", lastName: "Smith" }),
    c: newGuest({ id: "c", firstName: "Cy", lastName: "Old" }),
  };
  const result = plan("Name\r\nSarah Smith\r\n", existing);
  const held = result.ambiguous[0]!;
  const seating = { tables: { t1: { id: "t1", seatMode: "table", assignedGuestIds: ["a", "c"] } } };

  const written = applyImport(result, { add: new Set([held.id]), remove: new Set(["c"]) }, seating);

  expect(Object.keys(written.guests).sort()).toEqual(["a", "b", held.id].sort());
  expect((written.seating!["tables"] as Record<string, { assignedGuestIds: string[] }>)["t1"]!.assignedGuestIds).toEqual(["a"]);
});

test("an import that removes nobody leaves the seating alone", () => {
  const written = applyImport(plan("Name\r\nAnn Lee\r\n"), { add: new Set(), remove: new Set() }, { tables: {} });
  expect(written.seating).toBeNull();
});

test("re-importing over a guest keeps their groups, tags and plus-one", () => {
  const existing = {
    a: newGuest({
      id: "a",
      firstName: "Ann",
      lastName: "Lee",
      groupId: "college",
      familyId: "lees",
      tags: ["usher"],
      plusOneOf: "b",
    }),
  };
  const result = plan("Name,Notes\r\nAnn Lee,from the RSVP\r\n", existing);
  expect(result.guests["a"]).toMatchObject({
    groupId: "college",
    familyId: "lees",
    tags: ["usher"],
    plusOneOf: "b",
    notes: "from the RSVP",
  });
});

test("two rows cannot both be the one guest already on the list", () => {
  const existing = { a: newGuest({ id: "a", firstName: "Ann", lastName: "Lee" }) };
  const result = plan("Name,Dietary\r\nAnn Lee,Vegan\r\nAnn Lee,Halal\r\n", existing);
  // The first is her; the second is someone else with her name.
  expect(result.guests["a"]!.dietary).toBe("vegan");
  expect(result.added).toHaveLength(1);
  expect(result.added[0]!.dietary).toBe("halal");
});

test("a side is whoever the couple says each answer means", () => {
  const table = parseCsv("Name,Side\r\nAnn Lee,Alex's family\r\nBo Ray,Bride\r\nCy Dee,Both\r\n");
  const mapping = guessMapping(table.headers);
  const guessed = guessSideMeaning(sideAnswers(table, mapping), { partners: ["Alex", "Sam"] });
  // A partner's name and "both" are read; "Bride" does not say which of them.
  expect(guessed).toEqual({ "Alex's family": "a", Bride: "", Both: "both" });

  const result = planImport(table, mapping, { rsvp: {}, side: { ...guessed, Bride: "b" } }, {});
  expect(result.added.map((g) => g.side)).toEqual(["a", "b", "both"]);
});

test("reads a surname-first name, and leaves a +1 out of the surname", () => {
  const rows = [["Smith, John"], ["Ann Lee +1"], ["Bo Day, Jr"]];
  const table = parseCsv(toCsv(["Name"], rows));
  const plan = planImport(table, guessMapping(table.headers), { rsvp: {}, side: {} }, {});
  expect(plan.added.map((guest) => [guest.firstName, guest.lastName])).toEqual([["John", "Smith"], ["Ann", "Lee"], ["Bo Day", "Jr"]]);
});

test("a household is matched on where its people sit, whichever row comes first", () => {
  const rows = ["Ann Lee,Lee,Work · Analysts", "Bo Lee,Lee,Work"];
  for (const order of [rows, [...rows].reverse()]) {
    const written = applyImport(plan(["Name,Household,Group", ...order, ""].join("\r\n")), { add: new Set(), remove: new Set() }, {});
    expect(Object.keys(written.seating!["families"] as object)).toHaveLength(2);
  }
});

test("an address column is kept as the postal address, and is not an email address", () => {
  const table = parseCsv('Name,Email address,Address\nAda Byron,ada@example.com,"14 Mill Lane\nLudlow"');
  const mapping = guessMapping(table.headers);
  expect(mapping).toMatchObject({ email: "Email address", address: "Address" });
  const plan = planImport(table, mapping, { rsvp: {}, side: {} }, {});
  expect(plan.added[0]!.postalAddress).toBe("14 Mill Lane\nLudlow");
});

test("a new address from a file is the whole household's, and one export line each", () => {
  const before = Object.fromEntries(["ada", "tom"].map((id) => [id, newGuest({ id, firstName: id, familyId: "f", postalAddress: "1 The Green" })]));
  const table = parseCsv('First name,Address\nada,"14 Mill Lane\r\nLudlow"');
  const plan = planImport(table, guessMapping(table.headers), { rsvp: {}, side: {} }, before);
  const { guests } = applyImport(plan, { add: new Set(), remove: new Set() }, {});
  expect(Object.values(readGuests(migrate({ guests }))).map((guest) => guest.postalAddress)).toEqual(["14 Mill Lane\nLudlow", "14 Mill Lane\nLudlow"]);
});

const read = (headers: string[], ...cells: string[][]) => ({
  headers,
  rows: cells.map((row) => Object.fromEntries(headers.map((header, i) => [header, row[i] ?? ""]))),
});
const none = { rsvp: {}, side: {} };

test("Bridebook's template names, and Party, Table and Age Group, are found", () => {
  expect(guessMapping(["Guest Name", "Guest Group", "Email Addresses", "Postal Addresses"])).toMatchObject({
    fullName: "Guest Name", group: "Guest Group", email: "Email Addresses", address: "Postal Addresses",
  });
  // A first name beside "Party" is not a surname in two halves.
  expect(guessMapping(["First Name", "Party / Household", "Meal", "Table", "Age Group / Child"])).toMatchObject({
    lastName: null, family: "Party / Household", entree: "Meal", table: "Table", child: "Age Group / Child",
  });
});

test("a Table column seats people, making only the tables the room lacks", () => {
  const table = read(["Name", "Table", "Child"], ["Ann Lee", "3", "Adult"], ["Bo Lee", "3", "Child"], ["Cy Fox", "Top", ""]);
  const plan = planImport(table, guessMapping(table.headers), none, {});
  const written = applyImport(plan, { add: new Set(), remove: new Set() }, {});
  const tables = Object.values(written.seating!["tables"] as Record<string, { label: string; assignedGuestIds: string[] }>);
  expect(tables.map((t) => [t.label, t.assignedGuestIds.length])).toEqual([["Table 3", 2], ["Top", 1]]);
  expect(plan.added.map((g) => g.child ?? false)).toEqual([false, true, false]);

  // Again: the same people, already seated, move nowhere and make no more tables.
  const again = planImport(table, guessMapping(table.headers), none, written.guests as never);
  expect(again.places).toEqual([]);
  expect(again.unchanged).toBe(3);
});

test("a name twice in the file is flagged", () => {
  const table = read(["Name"], ["Ann Lee"], ["ann lee"]);
  expect(planImport(table, guessMapping(table.headers), none, {}).repeated).toEqual(["ann lee"]);
});

const importInto = (table: ReturnType<typeof read>, seating: Record<string, unknown>) =>
  applyImport(planImport(table, guessMapping(table.headers), none, {}), { add: new Set(), remove: new Set() }, seating);
const round = (label: string, capacity: number, seats: Array<string | null>, seatMode = "table") => ({
  tables: { t1: { id: "t1", label, type: "round", capacity, x: 0, y: 0, assignedGuestIds: seats, seatMode } },
});
type Tables = Record<string, { label: string; assignedGuestIds: Array<string | null> }>;

test("a table that is full takes nobody else", () => {
  const written = importInto(read(["Name", "Table"], ["Ann Lee", "Top"], ["Bo Lee", "Top"]), round("Top", 2, ["x"]));
  expect((written.seating!["tables"] as Tables)["t1"]!.assignedGuestIds).toHaveLength(2);
});

test("at a table with numbered seats, whoever is sitting stays in their seat", () => {
  const written = importInto(read(["Name", "Table"], ["Ann Lee", "Top"]), round("Top", 4, [null, "x", null, null], "seat"));
  const seats = (written.seating!["tables"] as Tables)["t1"]!.assignedGuestIds;
  expect(seats[1]).toBe("x");
  expect(seats[0]).not.toBeNull();
});

test("a room that already has tables gets no new ones, and TBC is not a table", () => {
  expect(importInto(read(["Name", "Table"], ["Ann Lee", "Gazebo"]), round("Top", 8, [])).seating).toBeNull();
  expect(importInto(read(["Name", "Table"], ["Ann Lee", "TBC"]), {}).seating).toBeNull();
});

test("replacing the list never takes someone whose name is in the file twice over", () => {
  const sarah = (id: string) => newGuest({ id, firstName: "Sarah", lastName: "Smith" });
  const gone = newGuest({ id: "g3", firstName: "Gone", lastName: "Guest" });
  const table = read(["Name"], ["Sarah Smith"]);
  const plan = planImport(table, guessMapping(table.headers), none, { g1: sarah("g1"), g2: sarah("g2"), g3: gone });
  expect(plan.replaceable.map((g) => g.id)).toEqual(["g3"]);
});
