import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "@jfrusher/knotwork";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { readQuotes } = await import("@/lib/model/slices");
const { MoneyPage } = await import("./MoneyPage");

beforeEach(() => {
  const raw = { quotes: { later: "kept" } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw) });
});
afterEach(() => cleanup());

test("two quotes for the same thing are set side by side with what each will really cost", async () => {
  const user = userEvent.setup();
  render(<MoneyPage />);
  const section = () => within(screen.getByRole("region", { name: "Quotes" }));

  for (const [supplier, each] of [["Fern", "1000"], ["Bloom", "900"]] as const) {
    await user.click(section().getByRole("button", { name: "Add a quote" }));
    await user.type(section().getByLabelText("New quote: supplier"), `${supplier}{Tab}`);
    await user.type(section().getByLabelText(`${supplier}: what it is for`), "Flowers{Tab}");
    await user.type(section().getByLabelText(`${supplier}: price of line 1`), `${each}{Tab}`);
  }
  await user.selectOptions(section().getByLabelText("Bloom: VAT or tax"), "added");
  await user.type(section().getByLabelText("Bloom: VAT or tax rate"), "20{Tab}");

  const table = section().getByRole("table", { name: "Flowers: quotes side by side" });
  expect(within(table).getByRole("row", { name: /You will pay/ }).textContent).toContain("£1,000");
  expect(within(table).getByRole("row", { name: /You will pay/ }).textContent).toContain("£1,080");
  // What a quote leaves out is the question to send back, and so it says so.
  expect(within(table).getByRole("row", { name: /^VAT or tax/ }).textContent).toContain("Not mentioned");

  expect(readQuotes(useKnotworkStore.getState().doc)).toHaveLength(2);
  expect((useKnotworkStore.getState().raw["quotes"] as Record<string, unknown>)["later"]).toBe("kept");
});

test("a new line is charged service too, and tax with no rate is not passed off as the total", async () => {
  const user = userEvent.setup();
  render(<MoneyPage />);
  const section = () => within(screen.getByRole("region", { name: "Quotes" }));

  await user.click(section().getByRole("button", { name: "Add a quote" }));
  await user.type(section().getByLabelText("New quote: price of line 1"), "1000{Tab}");
  await user.type(section().getByLabelText("New quote: service charge per cent"), "10{Tab}");
  await user.click(section().getByRole("button", { name: "Add a line" }));
  await user.type(section().getByLabelText("New quote: price of line 2"), "500{Tab}");
  await user.selectOptions(section().getByLabelText("New quote: VAT or tax"), "added");

  expect(readQuotes(useKnotworkStore.getState().doc)[0]!.lines.map((l) => l.service)).toEqual([true, true]);
  expect(section().getByText(/this total is before it/)).toBeTruthy();
});

test("using a quote writes nothing until Save, and one undo takes it all back", async () => {
  const user = userEvent.setup();
  const team = { id: "t1", name: "Fern", cost: 500, deposit: 100, notes: "Ring first.", later: "kept" };
  const raw = { crew: { teams: [team], jobs: [], plan: [{ id: "p1", what: "Flowers", amount: 900 }], later: "kept" } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [] });
  render(<MoneyPage />);
  const section = () => within(screen.getByRole("region", { name: "Quotes" }));
  const stored = () => useKnotworkStore.getState().raw["crew"] as Record<string, unknown>;

  await user.click(section().getByRole("button", { name: "Add a quote" }));
  await user.type(section().getByLabelText("New quote: supplier"), "fern{Tab}");
  await user.type(section().getByLabelText("fern: price of line 1"), "1000{Tab}");
  await user.type(section().getByLabelText("fern: deposit"), "25{Tab}");
  await user.click(section().getByRole("button", { name: "Use this quote" }));
  await user.type(section().getByLabelText(/Checklist job/), "Give Fern final numbers");
  await user.type(section().getByLabelText(/Note on the supplier/), "Needs power.");
  expect(stored()).toEqual(raw.crew);

  await user.click(section().getByRole("button", { name: "Save to the budget" }));
  expect(stored()).toMatchObject({
    teams: [{ ...team, cost: 1000, deposit: 250, notes: "Ring first.\nNeeds power." }],
    jobs: [{ label: "Give Fern final numbers", teamId: null, blockId: null, status: "todo" }],
    plan: raw.crew.plan,
    later: "kept",
  });

  useKnotworkStore.getState().undo();
  expect(stored()).toEqual(raw.crew);
});

test("a supplier not yet listed is added once, however often the quote is used", async () => {
  const user = userEvent.setup();
  render(<MoneyPage />);
  const section = () => within(screen.getByRole("region", { name: "Quotes" }));

  await user.click(section().getByRole("button", { name: "Add a quote" }));
  await user.type(section().getByLabelText("New quote: supplier"), "Bloom{Tab}");
  await user.type(section().getByLabelText("Bloom: price of line 1"), "900{Tab}");
  for (let i = 0; i < 2; i++) {
    await user.click(section().getByRole("button", { name: "Use this quote" }));
    await user.click(section().getByRole("button", { name: "Save to the budget" }));
  }
  const teams = (useKnotworkStore.getState().raw["crew"] as { teams: unknown[] }).teams;
  expect(teams).toMatchObject([{ name: "Bloom", cost: 900, deposit: null }]);
});

test("a second use goes to the same supplier, keeps a paid deposit and shows the job it made", async () => {
  const user = userEvent.setup();
  const raw = { crew: { teams: [{ id: "t1", name: "Florist", cost: null, deposit: 100, depositPaidOn: "2026-01-02" }], jobs: [] } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [] });
  render(<MoneyPage />);
  const section = () => within(screen.getByRole("region", { name: "Quotes" }));
  const crew = () => useKnotworkStore.getState().raw["crew"] as { teams: unknown[]; jobs: unknown[] };

  await user.click(section().getByRole("button", { name: "Add a quote" }));
  await user.type(section().getByLabelText("New quote: supplier"), "Fern{Tab}");
  await user.type(section().getByLabelText("Fern: price of line 1"), "1000{Tab}");
  await user.type(section().getByLabelText("Fern: deposit"), "25{Tab}");
  await user.click(section().getByRole("button", { name: "Use this quote" }));
  await user.selectOptions(section().getByLabelText("Supplier in the budget"), "t1");
  await user.type(section().getByLabelText(/Checklist job/), "Send numbers");
  await user.click(section().getByRole("button", { name: "Save to the budget" }));
  expect(document.activeElement?.textContent).toBe("Use this quote");

  await user.click(section().getByRole("button", { name: "Use this quote" }));
  expect((section().getByLabelText("Supplier in the budget") as HTMLSelectElement).value).toBe("t1");
  // The job it made is the Checklist's now: shown, not rewritten.
  expect(section().queryByLabelText(/Checklist job/)).toBeNull();
  expect(section().getByText(/Already on your Checklist: Send numbers/)).toBeTruthy();
  await user.click(section().getByRole("button", { name: "Save to the budget" }));
  expect(crew().teams).toMatchObject([{ id: "t1", cost: 1000, deposit: 100 }]);
  expect(crew().jobs).toHaveLength(1);
});
