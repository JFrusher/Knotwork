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
  const fetch = server("partner", [{ id, question: "First dance song?", answer: null }]);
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
  fireEvent.change(screen.getByRole("textbox", { name: "New question" }), { target: { value: "Speeches?" } });
  expect((await axe.run(container)).violations).toEqual([]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask" })));
  const sent = fetch.mock.calls.find(([, init]) => init?.method === "POST")!;
  expect(JSON.parse(sent[1]!.body as string)).toEqual({ wedding: "w1", question: "Speeches?" });
});
