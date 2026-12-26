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
