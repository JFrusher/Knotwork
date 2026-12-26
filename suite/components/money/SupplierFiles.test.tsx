import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { quoteFileName, readQuoteFileName, sharedBody } from "@/lib/planner/files";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined }));
vi.mock("@/components/shell/SharedFiles", () => ({ useMember: () => ({ wedding: "w", account: "a" }) }));
vi.mock("@/components/ui/Confirm", () => ({ useConfirm: () => async () => true }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { MoneyPage } = await import("./MoneyPage");

const team = { id: "team_1", tag: null, name: "Rosie's Flowers", phone: "", notes: "" };
const quote = { id: "quote_1", supplier: "Rosie's Flowers", what: "Flowers", lines: [{ id: "qline_1", text: "Bouquet", qty: 1, each: 100, service: false }], servicePercent: null, vat: "included", vatPercent: null, deposit: null, depositIsPercent: true, goodUntil: "", balanceDueOn: "" };

let stored: string[] = [];
let refuse = false;
beforeEach(() => {
  stored = [];
  refuse = false;
  const raw = { crew: { teams: [team] }, quotes: { items: [quote] } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") return new Response(null, { status: 200 });
    if (init?.method === "POST") {
      if (refuse) return Response.json({ error: "A file with that name is already here." }, { status: 409 });
      stored.push((JSON.parse(String(init.body)) as { name: string }).name);
      return Response.json({ uploadUrl: "https://storage.example/upload" });
    }
    return Response.json({ planned: false, files: stored.map((name) => ({ name, size: 10, url: "https://storage.example/f?token=t" })) });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const keep = (...names: string[]) => {
  render(<MoneyPage />);
  fireEvent.click(screen.getByText("Rosie's Flowers", { selector: "summary span" }));
  const files = names.map((name) => new File(["x"], name, { type: "application/pdf" }));
  fireEvent.change(screen.getByLabelText(/Keep a file with Rosie's Flowers/), { target: { files } });
};

test("a file kept with a quote is listed under its supplier, and downloads by its own name", async () => {
  keep("quote.pdf");
  const link = await screen.findByRole("link", { name: "Rosie's Flowers: quote.pdf" });
  expect(stored).toEqual([expect.stringMatching(/^quote=team_1=f_\w+=quote\.pdf$/)]);
  expect(new URL(link.getAttribute("href")!).searchParams.get("download")).toBe("quote.pdf");
});

test("a supplier paid in full can still have their file kept", async () => {
  const raw = { crew: { teams: [{ ...team, cost: 100, balancePaidOn: "2026-01-01" }] }, quotes: { items: [quote] } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });
  keep("quote.pdf");
  expect(await screen.findByRole("link", { name: "Rosie's Flowers: quote.pdf" })).toBeTruthy();
});

test("each file that could not be kept is named, and the others are still tried", async () => {
  refuse = true;
  keep("one.pdf", "two.pdf");
  const said = (await screen.findByRole("alert")).textContent;
  expect(said).toContain("one.pdf: A file with that name is already here.");
  expect(said).toContain("two.pdf:");
});

test("a file stays listed after its supplier is removed", async () => {
  stored = ["quote=team_gone=f_1=quote.pdf", "mood board.png"];
  render(<MoneyPage />);
  const section = await screen.findByRole("region", { name: "Files from suppliers" });
  expect(await within(section).findByRole("link", { name: "A supplier since removed: quote.pdf" })).toBeTruthy();
  expect(within(section).getAllByRole("link")).toHaveLength(1);
});

test("a stored quote name is kept within the limit and accepted by the server, and others with = are not", () => {
  const stored = quoteFileName("team_abc123ab", `${"é".repeat(200)}.pdf`);
  expect(stored.length).toBeLessThanOrEqual(120);
  expect(readQuoteFileName(stored)?.teamId).toBe("team_abc123ab");
  const accepts = (name: string) => sharedBody.safeParse({ wedding: "7b0c7f6e-9a53-4f0e-9a0b-2f5f3d9a1c11", account: "a", name }).success;
  expect(accepts(stored)).toBe(true);
  expect(accepts(quoteFileName("team_1", ".hidden"))).toBe(true);
  expect(accepts("quote=team_1=f_1=a/b")).toBe(false);
  // Two photos from a phone camera share a name; both must be kept.
  expect(quoteFileName("team_1", "image.jpg")).not.toBe(quoteFileName("team_1", "image.jpg"));
  expect(accepts(quoteFileName("team_1", `${"한".repeat(100)}.pdf`))).toBe(true);
  expect(accepts("a=b.pdf")).toBe(false);
});
