// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ConnectVenue } from "./ConnectVenue";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("./useVenuePage", () => ({ useVenuePage: () => ({ page: { name: "The Barn", layouts: [], stock: [] }, problem: null }) }));

afterEach(cleanup);

const open = (over: Record<string, unknown>) => {
  const doc = { ...emptyKnotwork(), ...over };
  useKnotworkStore.setState({ status: "ready", doc: doc as never, raw: doc as never, weddingId: "w1", cloudStatus: "idle", cloudUnstarted: false });
  render(<ConnectVenue token="t" />);
};
const box = (name: RegExp) => screen.getByRole("checkbox", { name }) as HTMLInputElement;

test("coming back, the boxes show what the venue already sees, not the defaults", () => {
  open({ crew: { teams: [{ id: "venue-t", name: "The Barn", shares: ["diets"] }] } });
  expect(box(/diet/).checked).toBe(true);
  expect(box(/table plan/).checked).toBe(false);
});

test("a date left blank does not erase the wedding's date", async () => {
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "no" }), { status: 500 }));
  open({ event: { ...emptyKnotwork().event, date: "2027-05-01" } });
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ann" } });
  fireEvent.change(screen.getByLabelText("Your partner’s name"), { target: { value: "Bo" } });
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(useKnotworkStore.getState().doc.event.date).toBe("2027-05-01");
  expect(useKnotworkStore.getState().doc.event.coupleNames).not.toBe("");
});

test("a copy the account has not confirmed is not published", () => {
  open({});
  act(() => useKnotworkStore.setState({ cloudUnstarted: true }));
  expect(screen.queryByRole("button", { name: "Connect" })).toBeNull();
});

test("nothing is published while the wedding is still syncing", async () => {
  const fetching = vi.fn();
  vi.stubGlobal("fetch", fetching);
  open({ event: { ...emptyKnotwork().event, coupleNames: "Ann & Bo" } });
  act(() => useKnotworkStore.setState({ cloudStatus: "syncing" }));
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  expect((await screen.findByRole("alert")).textContent).toContain("still syncing");
  expect(fetching).not.toHaveBeenCalled();
});

test("nothing extra is shared until they tick it", () => {
  open({});
  for (const name of [/coming/, /table plan/, /diet/]) expect(box(name).checked).toBe(false);
});

test("the boxes cannot change while Connect is sending", () => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  open({ event: { ...emptyKnotwork().event, coupleNames: "Ann & Bo" } });
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  expect(box(/table plan/).closest("fieldset")!.disabled).toBe(true);
});

test("how tables are laid is offered once the wedding has Tables", () => {
  open({ tools: { shown: ["seating"] } });
  expect(screen.queryByRole("checkbox", { name: /is laid/ })).toBeNull();
  cleanup();
  open({ tools: { shown: ["seating", "tables"] } });
  expect(box(/is laid/).checked).toBe(false);
});
