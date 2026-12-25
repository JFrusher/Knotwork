// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import type { Knotwork } from "@jfrusher/knotwork";
import axe from "axe-core";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } }) }));
const confirm = vi.fn(async () => true);
vi.mock("@/components/ui/Confirm", () => ({ useConfirm: () => confirm }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { SIGNED_OFF } = await import("@/lib/signoff/signoff");
const { SignOff } = await import("./SignOff");

const planned = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")) as Knotwork;
beforeEach(() => useKnotworkStore.setState({ doc: planned }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const server = (role: string, signoffs: object[], planned = true) => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ role, planned, signoffs }));
  vi.stubGlobal("fetch", fetch);
  useKnotworkStore.setState({ weddingId: "w1" });
  return fetch;
};
const asked = { item: "timeline", askedAt: "2026-05-01T10:00:00Z", approvedAt: null, approvedBy: null, approvedOf: null };

test("the couple see only what they were asked, and their yes is to what is on screen", async () => {
  const fetch = server("partner", [asked]);
  const { container } = render(<SignOff />);
  const yes = await screen.findByRole("button", { name: "Approve the running order" });
  expect(screen.queryByText("Seating plan")).toBeNull();
  expect((await axe.run(container)).violations).toEqual([]);
  confirm.mockResolvedValueOnce(false);
  await act(async () => fireEvent.click(yes));
  expect(fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  await act(async () => fireEvent.click(yes));
  const post = fetch.mock.calls.find(([, init]) => init?.method === "POST")!;
  expect(JSON.parse(post[1]!.body as string)).toEqual({ wedding: "w1", item: "timeline", of: SIGNED_OFF.timeline(useKnotworkStore.getState().doc) });
});

test("the planner sees a yes that the plan has since moved on from, and asks again", async () => {
  server("planner", [{ ...asked, approvedAt: "2026-05-03T10:00:00Z", approvedBy: "Ada Example", approvedOf: "something older" }]);
  render(<SignOff />);
  expect(await screen.findByText("Changed since Ada Example approved it")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Ask again" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Ask for a yes" })).toBeTruthy();
});

test("nobody is asked to say yes to a plan that is not there", async () => {
  useKnotworkStore.setState({ doc: { ...planned, timeline: {}, seating: {} } });
  server("planner", []);
  render(<SignOff />);
  expect(await screen.findAllByText("Nothing in it yet")).toHaveLength(2);
  expect(screen.queryByRole("button")).toBeNull();
  cleanup();

  server("partner", [asked]);
  render(<SignOff />);
  await screen.findByText("Running order");
  expect(screen.queryByRole("button")).toBeNull();
});

test("a wedding with no planner has no sign-off", async () => {
  const fetch = server("partner", [], false);
  const { container } = render(<SignOff />);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  await act(async () => {});
  expect(container.innerHTML).toBe("");
});
