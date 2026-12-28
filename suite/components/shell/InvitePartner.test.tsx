// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "alex" } } }) } }) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { InvitePartner } = await import("./InvitePartner");

afterEach(() => {
  localStorage.clear();
  cleanup();
  vi.unstubAllGlobals();
});

const wedding = (people: { userId: string; role: string }[]) => {
  const fetch = vi.fn(async (url: string) => Response.json(url === "/api/accounts/invite" ? { token: "abc" } : { people }));
  vi.stubGlobal("fetch", fetch);
  useKnotworkStore.setState({ weddingId: "w1" });
  return fetch;
};

test("alone on the wedding, one tap makes a link to send", async () => {
  wedding([{ userId: "alex", role: "partner" }]);
  const { container } = render(<InvitePartner />);
  fireEvent.click(await screen.findByRole("button", { name: "Invite your partner" }));
  expect(await screen.findByRole("button", { name: "Copy invite" })).toBeTruthy();
  expect((await axe.run(container)).violations).toEqual([]);
});

test("a planner with no couple yet is offered a message to send them, with one link for both buttons", async () => {
  const fetch = wedding([{ userId: "alex", role: "planner" }]);
  useKnotworkStore.setState((s) => ({ doc: { ...s.doc, event: { ...s.doc.event, coupleNames: "Priya & Tom", date: "2027-02-14" } } }));
  const { container } = render(<InvitePartner />);
  fireEvent.click(await screen.findByRole("button", { name: "Make a link to copy" }));
  expect(await screen.findByRole("button", { name: "Copy invite" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Invite Priya & Tom" })).toBeTruthy();
  // Typed after the link was made: it still goes with what is copied.
  const writeText = vi.fn(async (_: string) => {});
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  fireEvent.change(screen.getByLabelText("Your name and business"), { target: { value: "Rowan Lane" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy invite" })));
  expect(writeText.mock.calls[0]![0]).toContain("from=Rowan+Lane");
  expect(fetch.mock.calls.filter(([url]) => url === "/api/accounts/invite")).toHaveLength(1);
  expect((await axe.run(container)).violations).toEqual([]);
});

test("nothing can be edited while the link is being made, so the draft matches the form", async () => {
  wedding([{ userId: "alex", role: "planner" }]);
  render(<InvitePartner />);
  const copy = await screen.findByRole("button", { name: "Make a link to copy" });
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  fireEvent.click(copy);
  expect(screen.getByLabelText("Their email").closest("fieldset")?.disabled).toBe(true);
});

test("with both of the couple there, or a planner whose couple have joined, it says nothing", async () => {
  for (const people of [[{ userId: "alex", role: "partner" }, { userId: "sam", role: "partner" }], [{ userId: "alex", role: "planner" }, { userId: "sam", role: "partner" }]]) {
    const fetch = wedding(people);
    const { container } = render(<InvitePartner />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.innerHTML).toBe("");
    cleanup();
  }
});

test("\"Not now\" puts the invite away, and it stays away when the page is opened again", async () => {
  wedding([{ userId: "alex", role: "partner" }]);
  const { container } = render(<InvitePartner />);
  fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
  expect(container.innerHTML).toBe("");
  cleanup();
  const fetch = wedding([{ userId: "alex", role: "partner" }]);
  const again = render(<InvitePartner />);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  expect(again.container.innerHTML).toBe("");
});
