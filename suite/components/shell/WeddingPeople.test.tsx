// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";
import type { PersonRecord } from "@/lib/accounts/store";

const del = vi.fn(async () => {});
vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: () => del() }));

const { ConfirmProvider } = await import("@/components/ui/Confirm");
const { WeddingPeople } = await import("./WeddingPeople");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useGuestLink } = await import("@/lib/share/guestLink");

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/*
 * The account page can't be signed into under Playwright (the e2e build has no
 * Supabase), so who sees which control is checked here, on the component, and
 * the rules behind them in `lib/accounts` and against PGlite.
 */
const PEOPLE: PersonRecord[] = [
  // In the order `wedding_people` returns them: by role, alphabetically.
  { userId: "ash", email: "ash@planners.example", role: "assistant", joinedAt: "2026-10-03" },
  { userId: "alice", email: "alice@example.com", role: "partner", joinedAt: "2026-10-01" },
  { userId: "pat", email: "pat@planners.example", role: "planner", joinedAt: "2026-10-02" },
];

function as(me: string) {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) =>
    Response.json(init?.method ? {} : { people: PEOPLE }),
  );
  vi.stubGlobal("fetch", fetch);
  const view = render(
    <ConfirmProvider>
      <WeddingPeople weddingId="w1" me={me} onNotice={() => {}} />
    </ConfirmProvider>,
  );
  return { fetch, view };
}

const rows = () => screen.getAllByRole("listitem").map((li) => li.textContent);

test("the couple sees everyone, assistants last, and can remove the planner and an assistant", async () => {
  as("alice");
  await screen.findByText("ash@planners.example");
  expect(rows()).toEqual([
    "alice@example.com · One of the couple (you)Leave",
    "pat@planners.example · PlannerRemove",
    "ash@planners.example · AssistantRemove",
  ]);
  // The couple invites the other of the two, or a planner; never an assistant.
  expect(screen.queryByRole("radio", { name: /Your assistant/ })).toBeNull();
});

test("the planner can invite an assistant and remove one, but not the couple", async () => {
  const { fetch } = as("pat");
  await screen.findByText("ash@planners.example");
  expect(rows()).toEqual([
    "alice@example.com · One of the couple",
    "pat@planners.example · Planner (you)Leave",
    "ash@planners.example · AssistantRemove",
  ]);

  fireEvent.click(screen.getByRole("radio", { name: "Your assistant" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy an invite link" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/accounts/invite", expect.objectContaining({ method: "POST" })));
  const sent = fetch.mock.calls.find(([url]) => url === "/api/accounts/invite")![1]!;
  expect(JSON.parse(sent.body as string)).toEqual({ weddingId: "w1", role: "assistant" });
});

test.each([
  ["Remove and make new links", true],
  ["Remove, keep links", false],
])("removing someone asks about the private links: %s", async (choice, renewLinks) => {
  const reload = vi.fn(async () => {});
  useGuestLink.setState({ load: reload });
  const { fetch } = as("alice");
  await screen.findByText("ash@planners.example");
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: choice, hidden: true }));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/accounts/members", expect.objectContaining({ method: "DELETE" })));
  const sent = fetch.mock.calls.find(([, init]) => init?.method === "DELETE")![1]!;
  expect(JSON.parse(sent.body as string)).toEqual({ weddingId: "w1", userId: "pat", renewLinks });
  // A link already on screen would otherwise show the old, dead address.
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(renewLinks ? 1 : 0));
});

test("once one of the couple has joined, the planner is not offered to invite the other", async () => {
  as("pat");
  await screen.findByText("ash@planners.example");
  expect(screen.queryByRole("radio", { name: /One of the couple/ })).toBeNull();
});

test("an assistant sees who is on the wedding, and can only leave", async () => {
  as("ash");
  await screen.findByText("ash@planners.example");
  expect(rows()).toEqual([
    "alice@example.com · One of the couple",
    "pat@planners.example · Planner",
    "ash@planners.example · Assistant (you)Leave",
  ]);
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  expect(screen.queryByText("Invite someone")).toBeNull();
});

test("each view has no accessibility violations", async () => {
  for (const me of ["alice", "pat", "ash"]) {
    const { view } = as(me);
    await screen.findByText("ash@planners.example");
    const { violations } = await axe.run(view.container);
    expect(violations.map((v) => v.id)).toEqual([]);
    cleanup();
  }
});

test("removing a planner says which assistants go too, even with none in the list: one may have joined since", async () => {
  const earlier = PEOPLE.filter((p) => p.userId !== "ash");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ people: earlier })));
  render(
    <ConfirmProvider>
      <WeddingPeople weddingId="w1" me="alice" onNotice={() => {}} />
    </ConfirmProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  expect(screen.getByText(/They lose access at once/).textContent).toContain("any assistants who joined after them");
});

test("while leaving, the page hears nothing that could move it on before its copy is removed; a refusal starts sync again", async () => {
  const startCloudSync = vi.fn(async () => {});
  useKnotworkStore.setState({ cloudStatus: "syncing", startCloudSync });
  const during: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.method) return Response.json({ people: PEOPLE });
    during.push(useKnotworkStore.getState().away);
    // A save already out is answered meanwhile.
    useKnotworkStore.setState({ cloudStatus: "idle" });
    return Response.json({ error: "Not now." }, { status: 500 });
  }));
  render(
    <ConfirmProvider>
      <WeddingPeople weddingId="w1" me="pat" onNotice={() => {}} />
    </ConfirmProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Leave", hidden: true }).at(-1)!);
  await waitFor(() => expect(during).toEqual(["leaving"]));
  await waitFor(() => expect(startCloudSync).toHaveBeenCalled());
  expect(useKnotworkStore.getState()).toMatchObject({ away: false, cloudStatus: "idle" });
});

test("a wedding left whose copy here can't be removed says so, and trying again removes it and moves on", async () => {
  del.mockRejectedValueOnce(new Error("storage is gone"));
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => Response.json(init?.method ? {} : { people: PEOPLE })));
  render(
    <ConfirmProvider>
      <WeddingPeople weddingId="w1" me="pat" onNotice={() => {}} />
    </ConfirmProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Leave", hidden: true }).at(-1)!);
  const again = await screen.findByRole("button", { name: "Try again", hidden: true });
  expect(assign).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().away).toBe("leaving");
  fireEvent.click(again);
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  useKnotworkStore.setState({ away: false });
});
