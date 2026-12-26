// @vitest-environment node
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { gather, guestRows, guestsCsv, NO_FILTER, replyProgress, shownRows } from "./list";

const doc = migrate({
  guests: {
    g1: { id: "g1", firstName: "Ada", lastName: "Byron", groupId: "gr1", subgroupId: "sg1", familyId: "f1", rsvpAt: "2026-12-21T10:00:00Z", rsvpStatus: "confirmed", side: "a", assignedTableId: "t10", dietary: "vegan", dietaryRaw: "Vegan", tags: ["uni"] },
    g2: { id: "g2", firstName: "Alan", lastName: "Turing", rsvpStatus: "pending", side: "b", assignedTableId: null, plusOneOf: "g1" },
    g3: { id: "g3", firstName: "Grace", lastName: "Hopper", rsvpStatus: "declined", side: "", assignedTableId: "t2" },
    g4: { id: "g4", firstName: "Edsger", lastName: "Dijkstra", groupId: "gr2", rsvpStatus: "confirmed", side: "both", assignedTableId: "t2" },
  },
  seating: {
    groups: { gr1: { id: "gr1", name: "Uni friends" }, gr2: { id: "gr2", name: "Work" } },
    subgroups: { sg1: { id: "sg1", name: "Flatmates", parentGroupId: "gr1" } },
    families: { f1: { id: "f1", name: "Byron", memberIds: ["g1"] } },
    tables: {
      t2: { id: "t2", label: "Table 2", assignedGuestIds: ["g3", "g4"] },
      t10: { id: "t10", label: "Table 10", assignedGuestIds: ["g1"] },
    },
  },
});
const rows = guestRows(doc);
const names = (list: ReturnType<typeof shownRows>) => list.map((row) => row.name);

describe("the guest list", () => {
  it("joins each guest to their table, their words about food, and their plus-one", () => {
    const ada = rows.find((row) => row.guest.id === "g1")!;
    expect(ada).toMatchObject({ table: "Table 10", dietary: "Vegan", plusOne: "Brings Alan Turing" });
    expect(rows.find((row) => row.guest.id === "g2")!.plusOne).toBe("Guest of Ada Byron");
  });

  it("sorts tables as numbers, with nobody's table last either way round", () => {
    expect(names(shownRows(rows, NO_FILTER, { key: "table", direction: "ascending" }))).toEqual([
      "Edsger Dijkstra",
      "Grace Hopper",
      "Ada Byron",
      "Alan Turing",
    ]);
    expect(names(shownRows(rows, NO_FILTER, { key: "table", direction: "descending" })).at(-1)).toBe("Alan Turing");
  });

  it("puts replies still to come first", () => {
    expect(names(shownRows(rows, NO_FILTER, { key: "reply", direction: "ascending" }))[0]).toBe("Alan Turing");
  });

  it("filters by reply, table, requirement and text together", () => {
    const sort = { key: "name", direction: "ascending" } as const;
    expect(names(shownRows(rows, { ...NO_FILTER, table: "none" }, sort))).toEqual(["Alan Turing"]);
    expect(names(shownRows(rows, { ...NO_FILTER, table: "t2", reply: "confirmed" }, sort))).toEqual(["Edsger Dijkstra"]);
    expect(names(shownRows(rows, { ...NO_FILTER, dietary: "any" }, sort))).toEqual(["Ada Byron"]);
    expect(names(shownRows(rows, { ...NO_FILTER, text: "uni" }, sort))).toEqual(["Ada Byron"]);
    expect(names(shownRows(rows, { ...NO_FILTER, text: "table 2" }, sort))).toEqual(["Edsger Dijkstra", "Grace Hopper"]);
  });
});

describe("groups and progress", () => {
  it("shows a guest's group and subgroup, and whether they answered online", () => {
    const ada = rows.find((row) => row.guest.id === "g1")!;
    expect(ada).toMatchObject({ group: "Uni friends · Flatmates", online: true });
    expect(rows.find((row) => row.guest.id === "g3")).toMatchObject({ group: "", online: false });
  });
  it("filters by group, and by no group", () => {
    const sort = { key: "name", direction: "ascending" } as const;
    expect(names(shownRows(rows, { ...NO_FILTER, group: "gr2" }, sort))).toEqual(["Edsger Dijkstra"]);
    expect(names(shownRows(rows, { ...NO_FILTER, group: "none" }, sort))).toEqual(["Alan Turing", "Grace Hopper"]);
    expect(names(shownRows(rows, { ...NO_FILTER, text: "flatmates" }, sort))).toEqual(["Ada Byron"]);
  });
  it("gathers a filtered list under its subgroups and families, leaving the rest last", () => {
    expect(gather(rows, "group").map((s) => [s.name, names(s.rows), s.replied, s.asked])).toEqual([
      ["Uni friends · Flatmates", ["Ada Byron"], 1, 1],
      ["Work", ["Edsger Dijkstra"], 1, 1],
      ["", ["Alan Turing", "Grace Hopper"], 1, 1],
    ]);
    const kin = rows.map((row) => (["g1", "g3"].includes(row.guest.id) ? { ...row, family: "Byron", guest: { ...row.guest, familyId: "f1" } } : row));
    expect(gather(kin, "family").map((s) => [s.name, names(s.rows)])).toEqual([["Byron", ["Ada Byron", "Grace Hopper"]], ["", ["Alan Turing", "Edsger Dijkstra"]]]);
    const sort = { key: "name", direction: "ascending" } as const;
    expect(names(shownRows(kin, { ...NO_FILTER, group: "f1" }, sort))).toEqual(["Ada Byron", "Grace Hopper"]);
    expect(names(shownRows(kin, { ...NO_FILTER, group: "sg1" }, sort))).toEqual(["Ada Byron"]);
    expect(names(shownRows(kin, { ...NO_FILTER, group: "none" }, sort))).toEqual(["Alan Turing"]);
  });
  it("keeps two groups with the same name apart", () => {
    const twins = rows.map((row) => (row.guest.id === "g3" ? { ...row, group: "Work", guest: { ...row.guest, groupId: "twin" } } : row));
    const work = replyProgress(twins).groups.filter((g) => g.name === "Work");
    expect(work).toHaveLength(2);
  });
  it("counts who has replied, in all and by group, leaving a plus-one to their host", () => {
    expect(replyProgress(rows)).toEqual({
      replied: 3,
      total: 3,
      groups: [{ name: "No group", replied: 1, total: 1 }, { name: "Uni friends", replied: 1, total: 1 }, { name: "Work", replied: 1, total: 1 }],
    });
  });
});

describe("the guest list as a CSV", () => {
  it("has every guest with their table and food, and quotes what needs it", () => {
    const lines = guestsCsv(rows, doc).trim().split("\r\n");
    expect(lines[0]).toBe("Name,Known as,Email,Address,Reply,Side,Table,Diet,Main course,Plus-one,Group,Household,Tags,Notes");
    expect(lines).toHaveLength(5);
    expect(lines).toContain("Ada Byron,,,,confirmed,Partner one’s side,Table 10,Vegan,,Brings Alan Turing,Uni friends · Flatmates,Byron,uni,");
    expect(lines).toContain("Alan Turing,,,,pending,Partner two’s side,,,,Guest of Ada Byron,,,,");
  });
  it("adds a column for each event and each question the couple set, and none otherwise", () => {
    const asked = migrate({
      guests: { g1: { id: "g1", firstName: "Ada", lastName: "Byron", rsvpStatus: "confirmed", rsvpEvents: { cer: "yes", eve: "no" }, rsvpAnswers: { song: "Dancing Queen", bus: ["Yes", "No"] } } },
      rsvp: { events: [{ id: "cer", name: "Ceremony" }, { id: "eve", name: "Evening" }], questions: [{ id: "song", text: "Song" }, { id: "bus", text: "Coach" }] },
    });
    const lines = guestsCsv(guestRows(asked), asked).trim().split("\r\n");
    expect(lines[0]).toBe("Name,Known as,Email,Address,Reply,Side,Table,Diet,Main course,Plus-one,Group,Household,Tags,Notes,Ceremony,Evening,Song,Coach");
    expect(lines[1]).toBe("Ada Byron,,,,confirmed,,,,,,,,,,yes,no,Dancing Queen,Yes; No");
  });
});
