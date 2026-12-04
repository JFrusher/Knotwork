import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { SinceLast } = await import("./SinceLast");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

test("compares with the version from before the last visit, and credits the partner", async () => {
  const task = (status: string) => ({ id: "j1", label: "Book the florist", kind: "task", status });
  const before = { ...emptyKnotwork(), crew: { jobs: [task("todo")] } };
  const now = { ...emptyKnotwork(), crew: { jobs: [task("done")] } };
  localStorage.setItem("charis:seen:w1", "2026-12-02T10:00:00.000Z");
  const fetch = vi.fn(async (url: string) =>
    new Response(
      JSON.stringify(
        url.includes("/history/old")
          ? { document: before }
          : {
              entries: [
                { id: "new", savedAt: "2026-12-03T10:00:00.000Z", savedBy: "x", yours: false },
                { id: "old", savedAt: "2026-12-01T10:00:00.000Z", savedBy: "y", yours: true },
              ],
            },
      ),
    ),
  );
  vi.stubGlobal("fetch", fetch);
  useKnotworkStore.setState({ weddingId: "w1", status: "ready", raw: now, doc: migrate(now) });
  render(<SinceLast />);
  expect(await screen.findByText("Since you were last here, with your partner")).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/api/documents/history/old"));
  expect(localStorage.getItem("charis:seen:w1")! > "2026-12-02").toBe(true);
});
