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
