// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } }) }));
vi.mock("@/components/ui/Confirm", () => ({ useConfirm: () => async () => true }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { Questions } = await import("./Questions");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const id = "11111111-1111-4111-8111-111111111111";
const server = (role: string, questions: object[]) => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ role, planned: true, questions }));
  vi.stubGlobal("fetch", fetch);
  useKnotworkStore.setState({ weddingId: "w1" });
  return fetch;
};

test("one of the couple answers a question", async () => {
  const fetch = server("partner", [{ id, question: "First dance song?", answer: null, options: null }]);
  const { container } = render(<Questions />);
  fireEvent.change(await screen.findByRole("textbox", { name: "Your answer to: First dance song?" }), { target: { value: "At Last" } });
  expect((await axe.run(container)).violations).toEqual([]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send answer" })));
  const sent = fetch.mock.calls.find(([, init]) => init?.method === "PATCH")!;
  expect(JSON.parse(sent[1]!.body as string)).toEqual({ id, answer: "At Last" });
});

test("the planner asks, and sees what is still waiting", async () => {
  const fetch = server("planner", [{ id, question: "Stairs?", answer: null }]);
  const { container } = render(<Questions />);
  await screen.findByText("Waiting for their answer.");
  // Folded until wanted: seven empty boxes pushed the rest of the front page off the screen.
  expect(screen.queryByRole("textbox", { name: "New question" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "New question" }));
  fireEvent.change(screen.getByRole("textbox", { name: "New question" }), { target: { value: "Speeches?" } });
  expect((await axe.run(container)).violations).toEqual([]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask" })));
  const sent = fetch.mock.calls.find(([, init]) => init?.method === "POST")!;
  expect(JSON.parse(sent[1]!.body as string)).toEqual({ wedding: "w1", question: "Speeches?", options: null });
});

test("the couple tap a choice, and the planner puts it in the budget", async () => {
  const options = [{ label: "Meadow Co", price: 820 }, { label: "Petal House", price: 1300 }];
  const fetch = server("partner", [{ id, question: "Florist?", answer: null, options }]);
  const first = render(<Questions />);
  const pick = await screen.findByRole("button", { name: "Meadow Co · £820" });
  expect((await axe.run(first.container)).violations).toEqual([]);
  await act(async () => fireEvent.click(pick));
  const sent = fetch.mock.calls.find(([, init]) => init?.method === "PATCH")!;
  expect(JSON.parse(sent[1]!.body as string)).toEqual({ id, answer: "Meadow Co" });
  cleanup();

  server("planner", [{ id, question: "Florist?", answer: "Meadow Co", options }]);
  useKnotworkStore.setState({ status: "ready", raw: {} });
  render(<Questions />);
  const add = await screen.findByRole("button", { name: "Add to the budget" });
  await act(async () => fireEvent.click(add));
  expect(useKnotworkStore.getState().raw["crew"]).toMatchObject({ teams: [{ name: "Meadow Co", cost: 820 }] });
  expect(screen.getByText("In the budget.")).toBeTruthy();
});
