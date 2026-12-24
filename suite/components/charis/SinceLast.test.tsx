import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const updateUser = vi.fn(async (_: unknown) => ({ error: null }));
const user = { user_metadata: { charisSeen: { w1: "2026-12-02T10:00:00.000Z", other: "2026-11-01T00:00:00.000Z" } } };
vi.mock("@/lib/accounts/browserClient", () => ({
  browserClient: () => ({ auth: { getUser: async () => ({ data: { user } }), updateUser } }),
}));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { SinceLast } = await import("./SinceLast");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("compares with the version from before the last visit, credits the partner, and keeps the visit on the account", async () => {
  const task = (status: string) => ({ id: "j1", label: "Book the florist", kind: "task", status });
  const before = { ...emptyKnotwork(), crew: { jobs: [task("todo")] } };
  const now = { ...emptyKnotwork(), crew: { jobs: [task("done")] } };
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
  useKnotworkStore.setState({ weddingId: "w1", cloudStatus: "idle", status: "ready", raw: now, doc: migrate(now) });
  render(<SinceLast />);
  expect(await screen.findByText("Since you were last here, with others' changes")).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/api/documents/history/old"));
  await vi.waitFor(() => expect(updateUser).toHaveBeenCalled());
  // This visit, for this wedding, with the others' left as they were.
  const seen = (updateUser.mock.calls[0]![0] as { data: { charisSeen: Record<string, string> } }).data.charisSeen;
  expect(seen["other"]).toBe("2026-11-01T00:00:00.000Z");
  expect(seen["w1"]! > "2026-12-02").toBe(true);
});

test("the front page says nothing when only you changed something", async () => {
  const task = (status: string) => ({ id: "j1", label: "Book the florist", kind: "task", status });
  const before = { ...emptyKnotwork(), crew: { jobs: [task("todo")] } };
  const now = { ...emptyKnotwork(), crew: { jobs: [task("done")] } };
  const fetch = vi.fn(async (url: string) =>
    new Response(JSON.stringify(url.includes("/history/old") ? { document: before } : { entries: [{ id: "new", savedAt: "2026-12-03T10:00:00.000Z", yours: true }, { id: "old", savedAt: "2026-12-01T10:00:00.000Z", yours: true }] })),
  );
  vi.stubGlobal("fetch", fetch);
  Object.assign(user.user_metadata, { frontSeen: { w2: "2026-12-02T10:00:00.000Z" } });
  useKnotworkStore.setState({ weddingId: "w2", cloudStatus: "idle", status: "ready", raw: now, doc: migrate(now) });
  const { container } = render(<SinceLast seenKey="frontSeen" partnerOnly />);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/history/old")));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(container.innerHTML).toBe("");
});
