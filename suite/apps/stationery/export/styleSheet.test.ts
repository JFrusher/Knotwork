import { readFileSync, writeFileSync } from "node:fs";
import { migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { readGuests } from "@/lib/model/slices";
import { textOf } from "@/lib/pdf/readPdf";
import { BUNDLED_FONTS } from "../assets/fonts";
import { loadFont } from "../core/text/measure";
import { styleSheet } from "./styleSheet";

const doc = migrate(JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")));
const fonts = new Map(BUNDLED_FONTS.map((f) => [f.id, loadFont(f.id, f.family, new Uint8Array(readFileSync(`public/fonts/${f.file}`)))]));

test("one A4 page gives a supplier the colour codes and the fonts", async () => {
  const bytes = await styleSheet(doc, { colours: { main: "#f4c2c2", second: "#8a9a5b" }, lettering: "bold", layout: "script" }, fonts);
  if (process.env.SHOT) writeFileSync(process.env.SHOT, bytes);
  const { text, pages } = await textOf(bytes);
  expect(pages).toBe(1);
  for (const said of ["#F4C2C2", "#8A9A5B", "Playfair Display", "Lato", "Layout: Script"]) expect(text).toContain(said);
});

test("the sample card names no guest", async () => {
  const { text } = await textOf(await styleSheet(doc, { colours: "sage", lettering: "clean", layout: "classic" }, fonts));
  expect(text).toContain("invite you");
  for (const guest of Object.values(readGuests(doc))) if (guest.lastName.trim()) expect(text).not.toContain(guest.lastName);
});

test("names the lettering cannot print stop the sheet, rather than leaving blanks", async () => {
  const greek = { ...doc, event: { ...doc.event, partners: ["", ""] as [string, string], coupleNames: "Ελένη & Νίκος" } };
  await expect(styleSheet(greek, { colours: "sage", lettering: "flowing", layout: "classic" }, fonts)).rejects.toThrow("cannot print Ε");
});

test("a couple who write US English get it on the sheet", async () => {
  const us = { ...doc, event: { ...doc.event, words: "us" as const } };
  const { text } = await textOf(await styleSheet(us, { colours: "sage", lettering: "clean", layout: "classic" }, fonts));
  expect(text).toContain("Colors: Sage");
});
