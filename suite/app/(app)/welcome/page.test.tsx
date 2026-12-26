import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const list = vi.fn(async (): Promise<{ data: object[] | null }> => ({ data: [] }));
const registerPasskey = vi.fn(async (): Promise<{ error: { message: string } | null }> => ({ error: null }));
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({ auth: { passkey: { list }, registerPasskey } }) }));

const setSlices = vi.fn();
const confirmSaved = vi.fn(async (): Promise<void> => {});
const state = { status: "ready", cloudStatus: "idle", doc: { event: { partners: ["", ""], date: "" } }, setSlices };
vi.mock("@/lib/store/useKnotworkStore", () => {
  const useKnotworkStore = (pick: (s: typeof state) => unknown) => pick(state);
  useKnotworkStore.getState = () => state;
  return { useKnotworkStore, confirmSaved: () => confirmSaved() };
});
vi.mock("@/lib/model/useSuite", () => ({ eventChange: (_: unknown, patch: object) => [["event", patch]] }));

const { default: WelcomePage } = await import("./page");

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function at(search: string) {
  vi.stubGlobal("location", { ...window.location, search, replace: vi.fn() });
}

test("a new couple names the wedding, is offered a passkey, then goes in", async () => {
  at("?next=%2F&new=1");
  await act(async () => render(<WelcomePage />));
  fireEvent.change(screen.getByLabelText("One of you"), { target: { value: " Alex " } });
  fireEvent.change(screen.getByLabelText("The other"), { target: { value: "Sam" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /into our wedding/i })));
  expect(setSlices).toHaveBeenCalledWith([["event", { partners: ["Alex", "Sam"], date: "" }]], { label: "naming the wedding" });

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add a passkey" })));
  expect(registerPasskey).toHaveBeenCalled();
  expect(window.location.replace).toHaveBeenCalledWith("/");
});

test("a save that fails is said, and the page is not left", async () => {
  confirmSaved.mockRejectedValueOnce(new Error("quota"));
  at("?next=%2F&new=1");
  await act(async () => render(<WelcomePage />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /into our wedding/i })));
  expect(screen.getByRole("alert").textContent).toContain("could not be saved");
  expect(screen.queryByRole("button", { name: "Add a passkey" })).toBeNull();
  expect(window.location.replace).not.toHaveBeenCalled();
});

test("a planner starting a client's wedding is asked about the couple, not themselves", async () => {
  at("?next=%2F&new=1&client=1");
  await act(async () => render(<WelcomePage />));
  expect(screen.getByLabelText("One of the couple")).toBeTruthy();
  expect(screen.getByRole("button", { name: /open their wedding/i })).toBeTruthy();
});

test("the names wait for the account's copy, or the two would look like different weddings", async () => {
  state.cloudStatus = "syncing";
  at("?next=%2F&new=1&client=1");
  await act(async () => render(<WelcomePage />));
  expect((screen.getByRole("button", { name: /open their wedding/i }) as HTMLButtonElement).disabled).toBe(true);
  state.cloudStatus = "idle";
});

test("someone with a passkey already goes straight on to where they were going", async () => {
  list.mockResolvedValueOnce({ data: [{ id: "k1" }] });
  at("?next=%2Fweddings");
  await act(async () => render(<WelcomePage />));
  expect(screen.queryByRole("heading")).toBeNull();
  expect(window.location.replace).toHaveBeenCalledWith("/weddings");
});

test("someone joining their partner is not stopped for a passkey", async () => {
  at("?next=%2Finvite%2Fabc");
  await act(async () => render(<WelcomePage />));
  expect(screen.queryByRole("heading")).toBeNull();
  expect(window.location.replace).toHaveBeenCalledWith("/invite/abc");
});

test("'Not now' is remembered on this device", async () => {
  at("?next=%2Fguests");
  await act(async () => render(<WelcomePage />));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Not now" })));
  expect(window.location.replace).toHaveBeenCalledWith("/guests");
  cleanup();
  at("?next=%2Fguests");
  await act(async () => render(<WelcomePage />));
  expect(list).toHaveBeenCalledTimes(1);
  expect(window.location.replace).toHaveBeenCalledWith("/guests");
});

test("a link that points off this site goes to the app instead", async () => {
  list.mockResolvedValueOnce({ data: [{ id: "k1" }] });
  at("?next=%2F%2Fevil.example");
  await act(async () => render(<WelcomePage />));
  expect(window.location.replace).toHaveBeenCalledWith("/");
});
