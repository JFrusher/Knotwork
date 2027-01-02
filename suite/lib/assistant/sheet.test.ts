import { describe, expect, it } from "vitest";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import { contactDetails } from "./guard";
import { SHEET_CHARS, supplierFacts, venueFacts } from "./sheet";

const sheet: CallSheet = {
  wedding: { names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary" },
  supplier: "Eleanor Vane Photography",
  arrival: "07:45",
  people: ["Maya Ivers"],
  jobs: [{ label: "Ring Maya on 07700 900123 before Alex dresses", when: "13:30–14:15", where: "Orangery", during: "Ceremony" }],
  before: [{ label: "Email sam@example.com the shot list", by: "18 May 2028" }],
  calendar: { couple: "Alex & Sam", tagLabel: "Eleanor Vane Photography", events: [{ id: "a", label: "Sam's speech", location: "Hall", startMin: 810, endMin: 855 }] },
  numbers: { coming: 1, toReply: 0, courses: [{ course: "Ivers family risotto, 07700 900789", count: 1 }] },
  plannedBy: { name: "Priya Shah", contact: "07700 900456", website: "", colour: "", logo: "" },
};

describe("supplierFacts", () => {
  const { facts, names, hide } = supplierFacts(sheet);

  it("sends codes for the people it can name, and no contact details or planner", () => {
    for (const said of ["Alex", "Sam", "Maya", "Ivers", "Eleanor", "Priya", "07700", "example.com"]) expect(facts).not.toContain(said);
    expect(contactDetails(facts)).toBeNull();
    expect(facts).toContain("13:30–14:15");
    expect(names).toEqual({ C1: "Alex", C2: "Sam", S1: "Eleanor Vane Photography", P1: "Maya Ivers" });
  });

  it("codes the question the same way", () => {
    expect(hide("Where is Maya when Alex arrives?")).toBe("Where is P1 when C1 arrives?");
  });
});

it("tells her the note written for this supplier, with names swapped for codes", () => {
  const { facts } = supplierFacts({ ...sheet, note: `Ask for ${sheet.people[0]} at the side gate` });
  expect(JSON.parse(facts).noteForYou).toBe("Ask for P1 at the side gate");
});

// The route refuses anything longer, so a full two-sitting wedding must fit.
it("keeps a large sheet with a second sitting within what Charis accepts", () => {
  const diets = Array.from({ length: 20 }, (_, t) => ({ table: `Table ${t + 1}`, counts: ["Vegetarian", "Vegan", "Gluten free", "Nut allergy"].map((diet) => ({ diet, count: 2 })) }));
  const jobs = Array.from({ length: 12 }, (_, i) => ({ label: `Set up the flowers for part ${i + 1}`, when: "13:30–14:15", where: "Orangery", during: "Ceremony" }));
  const events = Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, label: `Part ${i + 1} of the day`, location: "Great Hall", startMin: 600 + i * 30, endMin: 630 + i * 30 }));
  const { facts } = supplierFacts({ ...sheet, jobs, diets, wholeDay: events, calendar: { ...sheet.calendar!, events }, sittings: [{ name: "Dinner", diets }] });
  expect(facts.length).toBeLessThanOrEqual(SHEET_CHARS);
});

describe("venueFacts", () => {
  it("never sends the page's email or phone, and counts each layout's seats", () => {
    const facts = venueFacts({
      name: "The Old Granary www.granary.example.com",
      maxGuests: 120,
      email: "hello@granary.example.com",
      phone: "01234 567890",
      stock: [{ type: "round", size: "6ft", seats: 10, quantity: 12 }],
      layouts: [{ name: "Summer", room: { tables: { t1: { capacity: 8, assignedGuestIds: [] }, t2: { capacity: 10, assignedGuestIds: [] } } } }],
    } as never);
    expect(facts).not.toContain("granary.example.com");
    expect(facts).not.toContain("567890");
    expect(JSON.parse(facts).mostGuestsSeated).toBe(120);
    expect(JSON.parse(facts).suggestedLayouts).toEqual([{ name: "Summer", tables: 2, seats: 18 }]);
  });
});
