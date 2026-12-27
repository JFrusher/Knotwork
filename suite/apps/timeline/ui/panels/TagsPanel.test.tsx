// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { TagsPanel } = await import("./TagsPanel");

afterEach(cleanup);

const open = (teams: object[]) => {
  useKnotworkStore.setState({ status: "ready", raw: {} });
  useKnotworkStore.getState().setSlices([
    ["timeline", { blocks: [{ id: "b1", label: "Cake", durationMin: 30, tags: ["cake"] }], tagDetails: [{ tag: "cake", phone: "01632 960001", arrivalMin: 1530 }] }],
    ["crew", { teams }],
  ]);
  render(<TagsPanel />);
  fireEvent.click(screen.getByRole("button", { name: /cake/i }));
};

test("a supplier with a card has their name, phone and arrival shown, and set there", () => {
  open([{ id: "t1", name: "Crumb Cakes", tag: "cake", phone: "01632 960009", arrivalMin: 1080 }]);
  expect(screen.getByText(/Arrives 18:00/)).toBeTruthy();
  expect(screen.getByText(/Crumb Cakes\. 01632 960009/)).toBeTruthy();
  for (const label of ["Name", "Phone", "Arrives"]) expect(screen.queryByLabelText(label)).toBeNull();
  expect(screen.queryByRole("button", { name: "Remove this number" })).toBeNull();
});

test("a supplier with no card can still be given an arrival, past midnight too", () => {
  open([]);
  const box = screen.getByLabelText("Arrives") as HTMLInputElement;
  expect(box.value).toBe("01:30 +1");
  fireEvent.change(box, { target: { value: "01:45 +1" } });
  fireEvent.blur(box);
  expect(useKnotworkStore.getState().raw["timeline"]).toMatchObject({ tagDetails: [{ tag: "cake", arrivalMin: 1545 }] });
});

test("a number typed here before the card had one still shows, and can be removed", () => {
  open([{ id: "t1", name: "Crumb Cakes", tag: "cake" }]);
  expect(screen.getByText(/01632 960001/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove this number" }));
  expect(screen.getByText(/No phone number yet/)).toBeTruthy();
});
