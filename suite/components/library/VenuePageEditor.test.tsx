import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { VenuePageEditor } from "./VenuePageEditor";

afterEach(() => {
  cleanup();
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
  await screen.findByText("Layout: Dinner");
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
