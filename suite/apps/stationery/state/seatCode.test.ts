// @vitest-environment jsdom
import { expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { emptyKnotwork, migrate } = await import("@jfrusher/knotwork");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useGuestLink } = await import("@/lib/share/guestLink");
const { useSiteLink } = await import("@/lib/site/link");
const { useStationery } = await import("./store");

const published = { token: "tok", key: "key", fingerprint: "f", publishedAt: "2026-12-01T00:00:00Z" };
const code = () => useStationery.getState().rows[0]!["Guest Link"];

test("the seat code opens the website at Find your seat when the website has it, else the guest link", () => {
  const raw = { ...emptyKnotwork(), guests: { ada: { id: "ada", firstName: "Ada", lastName: "Byron" } } } as unknown as Record<string, unknown>;
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", raw, doc: migrate(raw), past: [], future: [] });
  useGuestLink.setState({ weddingId: "w1", link: { ...published, showPlan: false } });
  useSiteLink.setState({ weddingId: "w1", link: { ...published, token: "site", photoId: null } });
  expect(code()).toMatch(/\/seat\/tok#k=key$/);

  useKnotworkStore.getState().setSlice("site", { sections: { seats: { on: true } } });
  expect(code()).toMatch(/\/site\/site#k=key&to=seats$/);

  useSiteLink.setState({ link: null });
  expect(code()).toMatch(/\/seat\/tok#k=key$/);
});
