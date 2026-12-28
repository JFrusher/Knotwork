import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { nodeFontSource } from "@/lib/pdf/nodeFontSource";
import { textOf } from "@/lib/pdf/readPdf";
import { guestName, isComing, readGuests, readSeating } from "@/lib/model/slices";
import { renderDietarySheet } from "./dietarySheet";

const doc = migrate(JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8")));
const guests = readGuests(doc);
const options = { eveningOnly: new Set<string>(), fontSource: nodeFontSource, coupleNames: "Alex & Sam" };

it("names every guest coming who eats differently, seated or not, and nobody who declined", async () => {
  const needs = Object.values(guests).filter((g) => g.dietary && isComing(g));
  const [unseated, declined] = needs;
  const changed = { ...guests, [declined!.id]: { ...declined!, firstName: "Zzdeclined", rsvpStatus: "declined" as const }, extra: { ...unseated!, id: "extra", firstName: "Zzunseated", dietaryRaw: "Coeliac, severe", dietary: "gluten-free" } };
  const { text } = await textOf((await renderDietarySheet(changed, readSeating(doc), options))!);
  expect(text).toContain("For the kitchen — Alex & Sam");
  expect(text).toContain("Not seated yet");
  expect(text).toContain("Gluten-free: Coeliac, severe");
  expect(text).toContain("Zzunseated");
  expect(text).not.toContain("Zzdeclined");
  for (const g of needs.filter((g) => g.id !== declined!.id)) expect(text).toContain(guestName(g));
});

it("is not a page at all when nobody has a requirement", async () => {
  const plain = Object.fromEntries(Object.entries(guests).map(([id, g]) => [id, { ...g, dietary: "" }]));
  expect(await renderDietarySheet(plain, readSeating(doc), options)).toBeNull();
});

it("carries a long list onto more pages rather than off the bottom of one", async () => {
  const many = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`g${i}`, { ...Object.values(guests)[0]!, id: `g${i}`, firstName: `Guest${i}`, dietary: "vegan", rsvpStatus: "confirmed" as const }]));
  const { text, pages } = await textOf((await renderDietarySheet(many, readSeating(doc), options))!);
  expect(pages).toBeGreaterThan(1);
  expect(text).toContain("Not seated yet (continued)");
  expect(text).toContain("Guest119");
});

it("keeps every guest on a page when their notes run long", async () => {
  const note = "severe allergy to many things, please ask before serving anything at all ".repeat(6);
  const table = Object.values(readSeating(doc).tables)[0]!;
  const long = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`g${i}`, { ...Object.values(guests)[0]!, id: `g${i}`, firstName: `Guest${i}`, dietary: "other", dietaryRaw: note, rsvpStatus: "confirmed" as const }]));
  const seating = { ...readSeating(doc), tables: { t: { ...table, assignedGuestIds: Object.keys(long) } } };
  const { text, pages } = await textOf((await renderDietarySheet(long, seating, options))!);
  expect(pages).toBeGreaterThan(1);
  expect(text).toContain("(continued)");
  expect(text).toContain("Guest19");
});
