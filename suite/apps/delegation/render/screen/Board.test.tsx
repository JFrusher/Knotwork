// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("next/link", () => ({ default: ({ children }: { children: unknown }) => children }));

const { emptyKnotwork, migrate } = await import("@jfrusher/knotwork");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { default: sampleDay } = await import("../../fixtures/sample-day.day.json");
const { sampleDoc } = await import("../../core/model/defaults");
const { crewSlice } = await import("../../state/sliceBridge");
const { useStore } = await import("../../state/store");
const { Board } = await import("./Board");

afterEach(cleanup);

test("adding a job keeps the rows already on the board instead of rebuilding them", () => {
  const raw = { ...emptyKnotwork(), crew: crewSlice(sampleDoc()), day: sampleDay } as Record<string, unknown>;
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<Board />);

  const row = screen.getAllByRole("listitem")[0];
  const before = screen.getAllByRole("listitem").length;
  act(() => {
    useStore.getState().addJob(sampleDoc().jobs.find((job) => job.blockId)?.blockId ?? "");
  });
  expect(screen.getAllByRole("listitem")).toHaveLength(before + 1);
  expect(row?.isConnected).toBe(true);
});
