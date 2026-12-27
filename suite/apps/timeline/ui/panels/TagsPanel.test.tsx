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
    ["timeline", { blocks: [{ id: "b1", label: "Cake", durationMin: 30, tags: ["cake"] }], tagDetails: [{ tag: "cake", arrivalMin: 1530 }] }],
    ["crew", { teams }],
  ]);
  render(<TagsPanel />);
  fireEvent.click(screen.getByRole("button", { name: /cake/ }));
};

test("a supplier with a card has their arrival shown, and set there", () => {
  open([{ id: "t1", name: "Crumb Cakes", tag: "cake", arrivalMin: 1080 }]);
  expect(screen.getByText(/Arrives 18:00/)).toBeTruthy();
  expect(screen.queryByLabelText("Arrives")).toBeNull();
});

test("a supplier with no card can still be given an arrival, past midnight too", () => {
  open([]);
  const box = screen.getByLabelText("Arrives") as HTMLInputElement;
  expect(box.value).toBe("01:30 +1");
  fireEvent.change(box, { target: { value: "01:45 +1" } });
  fireEvent.blur(box);
  expect(useKnotworkStore.getState().raw["timeline"]).toMatchObject({ tagDetails: [{ tag: "cake", arrivalMin: 1545 }] });
});
