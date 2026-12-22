// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { newGuest } from "@/lib/model/factories";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import SetupPage from "./page";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => null }));
vi.mock("@/components/guests/RsvpSetup", () => ({ RsvpSetup: () => null, RsvpButton: () => null }));

beforeEach(() => {
  const doc = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", weddingId: null, doc, raw: doc as unknown as Record<string, unknown> });
});
afterEach(cleanup);

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const paste = (names: string) => {
  press("Paste names");
  fireEvent.change(screen.getByLabelText("One name per line"), { target: { value: names } });
  press("Add them");
};
const names = () => Object.values(useKnotworkStore.getState().doc.guests as Record<string, { firstName: string }>).map((g) => g.firstName).sort();

test("tapping away and coming back keeps what was entered, and saving clears it", () => {
  const first = render(<SetupPage />);
  press("Next");
  paste("Ann");
  first.unmount();

  const second = render(<SetupPage />);
  expect(screen.getByText("1 guest so far.")).toBeTruthy();
  press(/^Next/);
  press("Save and continue");
  expect(names()).toEqual(["Ann"]);
  second.unmount();

  render(<SetupPage />);
  expect(screen.getByRole("heading", { name: "The two of you" })).toBeTruthy();
});

test("saving setup keeps a guest a partner added while it was open", () => {
  render(<SetupPage />);
  press("Next");
  paste("Ann");
  act(() => useKnotworkStore.getState().setSlices([["guests", { p: newGuest({ id: "p", firstName: "Partner", lastName: "Added" }) }]]));
  press(/^Next/);
  press("Save and continue");
  expect(names()).toEqual(["Ann", "Partner"]);
});

const accountArrives = () =>
  act(() => {
    useKnotworkStore.getState().setSlices([["event", { ...useKnotworkStore.getState().doc.event, partners: ["Robin", "Sasha"] }]]);
    useKnotworkStore.setState({ weddingId: "w1" });
  });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

test("an untouched form shows the account's wedding when it arrives after the page", () => {
  render(<SetupPage />);
  accountArrives();
  expect(field("The other").value).toBe("Sasha");
});

test("what was typed before the account answered is still there after tapping away", () => {
  const first = render(<SetupPage />);
  fireEvent.change(field("Venue"), { target: { value: "Test Barn" } });
  accountArrives();
  first.unmount();

  render(<SetupPage />);
  expect(field("Venue").value).toBe("Test Barn");
});

test("a draft carried onto one account's wedding is not offered to the next", () => {
  const first = render(<SetupPage />);
  fireEvent.change(field("Venue"), { target: { value: "Test Barn" } });
  accountArrives();
  first.unmount();
  act(() => useKnotworkStore.setState({ weddingId: "w2" }));

  render(<SetupPage />);
  expect(field("Venue").value).toBe("");
});

test("typing one name before the account answered keeps the other", () => {
  render(<SetupPage />);
  fireEvent.change(field("One of you"), { target: { value: "Rob" } });
  accountArrives();
  press("Next");
  press(/^(Later|Next)/);
  press("Save and continue");
  expect(useKnotworkStore.getState().doc.event.partners).toEqual(["Rob", "Sasha"]);
});
