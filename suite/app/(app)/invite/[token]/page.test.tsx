// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, act } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { ConfirmProvider } from "@/components/ui/Confirm";

// One object, as the real `browserClient` hands out.
const client = { auth: { getUser: async () => ({ data: { user: { id: "sam" } } }) } };
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => client }));
const InvitePage = (await import("./page")).default;

// jsdom has no dialogs of its own.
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

// What a new wedding holds once a date is given: the timeline publishes an empty day of its own accord.
const day = (blocks: unknown[]) => ({ kind: "cadence.day", version: 1, lanes: ["Main day"], day: { date: "2027-09-18" }, blocks, teams: [] });

/** Sam already has a wedding of their own, holding `document`. */
async function open(document: Record<string, unknown>) {
  let left = false;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/accounts/invite/abc") return left ? Response.json({ weddingId: "theirs" }) : Response.json({ error: "You already have a wedding of your own.", reason: "already-in-a-wedding" }, { status: 409 });
    if (init?.method === "DELETE") {
      left = true;
      return Response.json({});
    }
    if (url.startsWith("/api/accounts/weddings")) return Response.json({ weddings: [{ weddingId: "mine", role: "partner", names: "Sam & ?" }] });
    if (url.startsWith("/api/accounts/members")) return Response.json({ people: [{ userId: "sam" }] });
    return Response.json({ document });
  });
  vi.stubGlobal("fetch", fetch);
  const params = Promise.resolve({ token: "abc" });
  await act(async () =>
    void render(
      <ConfirmProvider>
        <Suspense>
          <InvitePage params={params} />
        </Suspense>
      </ConfirmProvider>,
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Join this wedding" }));
  await screen.findByRole("alert");
  return fetch;
}

test("opening the link while signed in joins nothing until Join is pressed", async () => {
  const fetch = vi.fn(async () => Response.json({ weddingId: "theirs" }));
  vi.stubGlobal("fetch", fetch);
  vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign: vi.fn() });
  await act(async () =>
    void render(
      <ConfirmProvider>
        <Suspense>
          <InvitePage params={Promise.resolve({ token: "abc" })} />
        </Suspense>
      </ConfirmProvider>,
    ),
  );
  const join = await screen.findByRole("button", { name: "Join this wedding" });
  expect(screen.getByText("Whoever sent you this link can see and change this wedding.")).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
  await act(async () => void fireEvent.click(join));
  expect(fetch).toHaveBeenCalledWith("/api/accounts/invite/abc", { method: "POST" });
});

test("an empty wedding of your own can be deleted on the spot, once confirmed, and you join", async () => {
  const assign = vi.fn();
  vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign });
  const fetch = await open({ guests: {}, day: day([]) });
  fireEvent.click(await screen.findByRole("button", { name: "Delete my empty wedding and join" }));
  fireEvent.click(await screen.findByRole("button", { name: "Delete mine and join" }));
  await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/open/theirs"));
  const removed = fetch.mock.calls.find(([, init]) => init?.method === "DELETE")![1]!;
  expect(JSON.parse(removed.body as string)).toEqual({ weddingId: "mine", userId: "sam" });
});

test("a wedding with guests on it is never offered for deleting", async () => {
  await open({ guests: { g1: { id: "g1" } } });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(screen.queryByRole("button", { name: "Delete my empty wedding and join" })).toBeNull();
});

test("nor is one with something in its day", async () => {
  await open({ day: day([{ id: "b1", label: "Vows" }]) });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(screen.queryByRole("button", { name: "Delete my empty wedding and join" })).toBeNull();
});
