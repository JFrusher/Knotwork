import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { VenuePageEditor } from "./VenuePageEditor";

// jsdom has no dialog.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const rooms = [{ id: "r", kind: "room" as const, name: "Dinner", createdAt: "2026-01-01" }];
const open = () =>
  render(
    <ConfirmProvider>
      <VenuePageEditor rooms={rooms} />
    </ConfirmProvider>,
  );
const answer = (body: unknown) => new Response(JSON.stringify(body));

test("what is typed while a room is loading is kept", async () => {
  let arrive = (_: Response) => {};
  vi.stubGlobal("fetch", (url: string) => (url === "/api/venues" ? Promise.resolve(answer({ page: null })) : new Promise<Response>((done) => (arrive = done))));
  open();
  const name = await screen.findByLabelText("Venue name");
  fireEvent.change(screen.getByLabelText("Add a layout from your kept rooms"), { target: { value: "r" } });
  fireEvent.change(name, { target: { value: "The Barn" } });
  arrive(answer({ content: { tables: {} } }));
  await screen.findByDisplayValue("Dinner");
  expect((name as HTMLInputElement).value).toBe("The Barn");
});

test("a server that cannot be reached is said, on opening and on publishing", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
  open();
  await screen.findByText("Your venue page could not be loaded.");
  cleanup();

  vi.stubGlobal("fetch", (_: string, init?: RequestInit) => (init ? Promise.reject(new TypeError("offline")) : Promise.resolve(answer({ page: null }))));
  open();
  fireEvent.change(await screen.findByLabelText("Venue name"), { target: { value: "The Barn" } });
  fireEvent.click(screen.getByRole("button", { name: "Publish the page" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("It could not be published."));
});

test("a stored page that cannot be read says so and can still be taken down", async () => {
  vi.stubGlobal("fetch", (_: string, init?: RequestInit) => Promise.resolve(answer(init ? { removed: true } : { page: { token: "t", content: { name: "The Barn" } } })));
  open();
  await screen.findByText("Your saved venue page cannot be read. Take it down to start again.");
  fireEvent.click(screen.getByRole("button", { name: "Take it down" }));
  const [, confirm] = await screen.findAllByRole("button", { name: "Take it down" });
  fireEvent.click(confirm!);
  await screen.findByLabelText("Venue name");
});

test("publishing and taking down cannot run over each other", async () => {
  let arrive = (_: Response) => {};
  vi.stubGlobal("fetch", (_: string, init?: RequestInit) =>
    init ? new Promise<Response>((done) => (arrive = done)) : Promise.resolve(answer({ page: { token: "t", content: { name: "The Barn", maxGuests: null, stock: [], layouts: [] } } })),
  );
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Update the page" }));
  const disabled = (name: string) => (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;
  expect([disabled("Update the page"), disabled("Take it down")]).toEqual([true, true]);
  arrive(answer({ token: "t" }));
  await waitFor(() => expect([disabled("Update the page"), disabled("Take it down")]).toEqual([false, false]));
});

test("hiding keeps the link, and the page can be shown again", async () => {
  const sent: unknown[] = [];
  vi.stubGlobal("fetch", (_: string, init?: RequestInit) => {
    if (init) sent.push([init.method, JSON.parse(init.body as string)]);
    return Promise.resolve(answer(init ? {} : { page: { token: "t", hidden: false, content: { name: "The Barn", maxGuests: null, stock: [], layouts: [] } } }));
  });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Hide the page" }));
  fireEvent.click(await screen.findByRole("button", { name: "Show the page" }));
  await screen.findByRole("button", { name: "Hide the page" });
  expect(sent).toEqual([["PATCH", { hidden: true }], ["PATCH", { hidden: false }]]);
  expect((screen.getByLabelText("Link for couples") as HTMLInputElement).value).toContain("/venue/t");
});

test("the room drawn in Seating goes on the page without keeping it first", async () => {
  useKnotworkStore.setState({ raw: { seating: { tables: { t: { id: "t", type: "round", assignedGuestIds: ["g"] } } } } });
  vi.stubGlobal("fetch", () => Promise.resolve(answer({ page: null })));
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Add the room drawn in Seating" }));
  expect((screen.getByLabelText("Layout") as HTMLInputElement).value).toBe("Layout 1");
  useKnotworkStore.setState({ raw: {} });
});

test("what is typed is still there after leaving to draw the room", async () => {
  vi.stubGlobal("fetch", () => Promise.resolve(answer({ page: null })));
  open();
  fireEvent.change(await screen.findByLabelText("Venue name"), { target: { value: "The Barn" } });
  cleanup();
  open();
  expect(((await screen.findByLabelText("Venue name")) as HTMLInputElement).value).toBe("The Barn");
});

test("a table setup laid in this wedding goes on the page, without the tables it was laid on", async () => {
  const plate = { id: "i", kind: "plate", name: "Plate", x: 0, y: 14.5, width: 25, height: 25, turn: 0, colour: "", brings: "venue" };
  useKnotworkStore.setState({ raw: { tableSetups: { setups: [{ id: "s", name: "Guest tables", place: [plate], middle: [], tableIds: ["t1"] }] } } });
  let sent: unknown;
  vi.stubGlobal("fetch", (_: string, init?: RequestInit) => {
    if (init) sent = JSON.parse(String(init.body));
    return Promise.resolve(answer(init ? { token: "t" } : { page: null }));
  });
  open();
  fireEvent.change(await screen.findByLabelText("Venue name"), { target: { value: "The Barn" } });
  fireEvent.click(screen.getByRole("button", { name: "Add the table setup “Guest tables”" }));
  expect(screen.queryByRole("button", { name: "Add the table setup “Guest tables”" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Publish the page" }));
  await screen.findByRole("status");
  const { id: _id, ...bare } = plate;
  expect((sent as { setups: unknown }).setups).toEqual([{ name: "Guest tables", place: [bare], middle: [] }]);
});

test("picking a setup from the library again updates the one on the page, and one name is held once", async () => {
  const setups = [{ name: "Guest tables", place: [], middle: [] }, { name: "Guest tables", cloth: "#000000", place: [], middle: [] }];
  vi.stubGlobal("fetch", (url: string) => Promise.resolve(answer(url === "/api/venues" ? { page: null } : { content: { setups } })));
  render(
    <ConfirmProvider>
      <VenuePageEditor rooms={[]} tables={[{ id: "k", kind: "tables", name: "Kept", createdAt: "2026-01-01" }]} />
    </ConfirmProvider>,
  );
  const pick = async () => fireEvent.change(await screen.findByLabelText("Add table setups from your library"), { target: { value: "k" } });
  await pick();
  await screen.findByText("Table setup: Guest tables");
  await pick();
  await waitFor(() => expect(screen.getAllByText("Table setup: Guest tables")).toHaveLength(1));
  expect(JSON.parse(sessionStorage.getItem("knotwork.venue.unsaved")!).draft.setups).toEqual([setups[1]]);
});
