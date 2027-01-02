// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { readTableSetups } from "@/lib/model/slicesDayDetail";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { UseVenueSetup } from "./UseVenueSetup";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("./useVenuePage", () => ({
  useVenuePage: () => ({
    page: { name: "The Barn", layouts: [], stock: [], maxGuests: null, setups: [{ name: "Guest tables", place: [{ kind: "plate", name: "Plate", x: 0, y: 14.5, width: 25, height: 25, turn: 0, colour: "", brings: "venue" }], middle: [] }] },
    problem: null,
  }),
}));

const TOKEN = "0123456789abcdef0123456789abcdef";
afterEach(cleanup);

const open = (offered: boolean) => {
  const doc = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", doc, raw: doc as unknown as Record<string, unknown>, weddingId: "w1", cloudStatus: "idle", cloudUnstarted: false });
  render(<UseVenueSetup token={TOKEN} index={0} name="Guest tables" offered={offered} />);
  return screen.getByRole("button", { name: "Use this setup" }) as HTMLButtonElement;
};

test("a couple gets their own copy of the setup, and Tables with it", () => {
  fireEvent.click(open(true));
  const { doc } = useKnotworkStore.getState();
  expect(readTableSetups(doc).setups.map((s) => [s.name, s.place.map((i) => i.name), s.tableIds])).toEqual([["Guest tables", ["Plate"], []]]);
  expect(hiddenToolIds(doc).has("tables")).toBe(false);
  expect(readTableSetups(doc).setups[0]!.from).toMatchObject({ token: TOKEN, venue: "The Barn", name: "Guest tables" });
});

test("someone Tables is not open to is told so, and nothing changes", () => {
  expect(open(false).disabled).toBe(true);
  expect(screen.getByText("Table setups are not open to your account yet.")).toBeTruthy();
});

test("one they already had is linked to the venue, not added again", () => {
  open(true);
  const raw = { ...useKnotworkStore.getState().raw, tableSetups: { setups: [{ id: "s", name: "Guest tables", place: [{ id: "i", kind: "plate", name: "Plate", x: 0, y: 14.5, width: 25, height: 25, turn: 0, colour: "", brings: "venue" }], middle: [], tableIds: [] }] } };
  useKnotworkStore.setState({ raw, doc: { ...emptyKnotwork(), ...raw } });
  fireEvent.click(screen.getByRole("button", { name: "Use this setup" }));
  const { setups } = readTableSetups(useKnotworkStore.getState().doc);
  expect(setups.map((s) => [s.id, s.from?.venue])).toEqual([["s", "The Barn"]]);
});

test("a venue link that is not one of ours is not followed", () => {
  const tableSetups = { setups: [{ id: "s", name: "Odd", place: [], middle: [], tableIds: [], from: { token: "../x", venue: "V", name: "Odd", taken: "" } }] };
  expect(readTableSetups({ ...emptyKnotwork(), tableSetups }).setups[0]).not.toHaveProperty("from");
});
