// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "alex" } } }) } }) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { InvitePartner } = await import("./InvitePartner");

afterEach(() => {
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

test("with both of the couple there, or only a planner asking, it says nothing", async () => {
  for (const people of [[{ userId: "alex", role: "partner" }, { userId: "sam", role: "partner" }], [{ userId: "alex", role: "planner" }, { userId: "sam", role: "partner" }]]) {
    const fetch = wedding(people);
    const { container } = render(<InvitePartner />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.innerHTML).toBe("");
    cleanup();
  }
});
