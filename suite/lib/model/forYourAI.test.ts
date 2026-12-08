import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { readGuests } from "./slices";
import { weddingForAI } from "./forYourAI";

const example = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8"));

describe("the wedding to paste into your own AI", () => {
  it("has names, replies, the day and tasks, and no contact details, dietary needs or notes", () => {
    const id = Object.keys(example.guests)[0]!;
    const planted = { ...example, guests: { ...example.guests, [id]: { ...example.guests[id], email: "ana@example.com", phone: "07700 900123", notes: "Mum's oldest friend", dietaryRaw: "No nuts at all" } } };
    const guests = Object.values(readGuests(migrate(planted)));
    expect(guests.some((g) => g.email === "ana@example.com" && g.notes === "Mum's oldest friend")).toBe(true);
    const text = weddingForAI(planted);
    expect(text).toMatch(/^Couple: .+/m);
    expect(text).toMatch(/^- \d\d:\d\d–\d\d:\d\d /m);
    for (const g of guests) {
      if (g.email) expect(text).not.toContain(g.email);
      if (g.notes.trim()) expect(text).not.toContain(g.notes.trim());
      if (g.dietaryRaw.trim()) expect(text).not.toContain(g.dietaryRaw.trim());
    }
    expect(text).not.toMatch(/ana@example|07700|oldest friend|No nuts/);
  });

  it("takes an email typed into a task out of the text", () => {
    const text = weddingForAI({ crew: { jobs: [{ id: "j", blockId: null, label: "Call sam@florist.com", notes: "", teamId: null, personIds: [], status: "todo", dueOn: "" }] } });
    expect(text).toContain("Call (removed)");
  });
});
