import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { importShareKey, newShareKey, seal } from "@/lib/share/crypto";
import { Booked } from "./Booked";

test("a link that will not open does not hide the ones that do", async () => {
  const key = (await newShareKey()).encoded;
  const sealed = await seal(await importShareKey(key), { supplier: "Florist", wedding: { names: "Ann & Bo", date: "2027-05-01", venue: "" } });
  const row = { key, publishedAt: "2026-12-27T00:00:00Z", confirmedAt: null };
  const odd = await seal(await importShareKey(key), { supplier: "Florist", wedding: { names: { not: "text" }, date: "2027-05-01", venue: "" } });
  const links = [
    { ...row, ...odd, token: "c".repeat(32) },
    { ...row, token: "a".repeat(32), ciphertext: "junk", iv: "junk" },
    { ...row, ...sealed, token: "b".repeat(32) },
  ];
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ links })));
  render(<Booked />);
  expect(await screen.findByRole("link", { name: "Ann & Bo" })).toBeTruthy();
  expect(screen.getAllByText("A link that will not open")).toHaveLength(2);
});
