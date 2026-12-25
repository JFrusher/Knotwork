// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) } }) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { AddressBook } = await import("./AddressBook");
const { ConfirmProvider } = await import("@/components/ui/Confirm");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const florist = { name: "Petal & Stem", tag: "florist", phone: "07700 900123", email: "" };
const band = { name: "The Quavers", tag: "band", phone: "", email: "band@example.com" };

const server = (role: string) => {
  const fetch = vi.fn(async (url: string, _init?: RequestInit) =>
    Response.json(url.startsWith("/api/accounts/members") ? { people: [{ userId: "u", role }] } : { suppliers: [{ ...florist, id: "s1", rating: 2, notes: "Private" }], account: "u" }),
  );
  vi.stubGlobal("fetch", fetch);
  useKnotworkStore.setState({ weddingId: "w1" });
  return fetch;
};

test("a planner adds a supplier from their book, and saves the ones it lacks", async () => {
  const fetch = server("planner");
  const onAdd = vi.fn();
  const { container } = render(<ConfirmProvider><AddressBook here={[band]} onAdd={onAdd} /></ConfirmProvider>);
  fireEvent.click(await screen.findByRole("button", { name: /^Add ?Petal & Stem to this wedding$/ }));
  // The planner's rating and notes stay in the book: a team on the wedding is seen by the couple.
  expect(onAdd).toHaveBeenCalledWith(florist);
  expect((await axe.run(container)).violations).toEqual([]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save this wedding’s suppliers (1)" })));
  const post = fetch.mock.calls.find(([, init]) => init?.method === "POST")!;
  expect(JSON.parse(post[1]!.body as string)).toEqual({ account: "u", suppliers: [band] });
});

test("the couple have no address book", async () => {
  const fetch = server("partner");
  const { container } = render(<ConfirmProvider><AddressBook here={[]} onAdd={() => {}} /></ConfirmProvider>);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  await act(async () => {});
  expect(container.textContent).toBe("");
});
