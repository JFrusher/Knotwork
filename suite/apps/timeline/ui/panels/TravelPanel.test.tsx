// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { TravelPanel } = await import("./TravelPanel");

test("a journey is named after the supplier's card, not what the Timeline once called them", () => {
  useKnotworkStore.setState({ status: "ready", raw: {} });
  const block = { durationMin: 30, tags: ["cake"] };
  useKnotworkStore.getState().setSlices([
    [
      "timeline",
      {
        blocks: [
          { ...block, id: "b1", label: "Collect", location: "Bakery", anchorMin: 600 },
          { ...block, id: "b2", label: "Set up", location: "Hall", anchorMin: 660 },
        ],
        tagDetails: [{ tag: "cake", displayName: "Old Name" }],
      },
    ],
    ["crew", { teams: [{ id: "t1", name: "Crumb Cakes", tag: "cake" }] }],
  ]);
  render(<TravelPanel />);
  expect(screen.getByText("Crumb Cakes")).toBeTruthy();
  expect(screen.queryByText("Old Name")).toBeNull();
});
