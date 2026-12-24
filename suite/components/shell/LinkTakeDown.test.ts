// @vitest-environment jsdom
import { emptyKnotwork } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { fingerprintParts, mergeCloudDocument } from "@/lib/documents/mergeCloudDocument";
import { useHelperLinks } from "@/lib/helpers/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useSupplierLinks } from "@/lib/suppliers/links";

// No planner on these weddings; the brand has its own tests.
vi.mock("@/lib/brand/brand", async (original) => ({ ...(await original<object>()), fetchBrand: async () => null }));

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
afterEach(() => vi.unstubAllGlobals());

const team = (id: string, name: string) => ({ id, name, colour: "#000000" });
const person = (id: string, name: string) => ({ id, name, teamId: null, phone: "" });

/** This device renamed a team while the partner added one and a helper: the crew clashes, and ours is kept. */
function clash() {
  const wedding = (teams: unknown[], people: unknown[]) => ({ ...emptyKnotwork(), crew: { jobs: [], teams, people } }) as unknown as Record<string, unknown>;
  const base = wedding([team("t1", "Florist")], []);
  const merged = mergeCloudDocument(
    wedding([team("t1", "Flowers")], []),
    wedding([team("t1", "Florist"), team("t2", "Band")], [person("p2", "Casey")]),
    fingerprintParts(base),
    (raw) => raw["day"],
  );
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", doc: merged.raw as never, raw: merged.raw, cloudConflicts: merged.conflicts });
  return merged;
}

test.each([
  ["helper", useHelperLinks, { personId: "p2" }],
  ["supplier", useSupplierLinks, { teamId: "t2" }],
] as const)("an unanswered crew clash does not take down the partner's %s link", async (_, used, of) => {
  // What the two stores share.
  const store = used as unknown as { setState(state: object): void; getState(): { keepCurrent(): Promise<void>; links?: unknown[] } };
  expect(clash().conflicts.map((c) => c.key)).toContain("crew");
  const link = { ...of, token: "t", key: "k", fingerprint: "f", publishedAt: "2026-01-01" };
  const methods: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    methods.push(init?.method ?? "GET");
    return Response.json({ links: [link], ticks: {} });
  }));
  store.setState({ weddingId: "w1", links: [] });
  await store.getState().keepCurrent();
  expect(methods).toEqual(["GET"]);
  expect(store.getState().links).toEqual([link]);
});
