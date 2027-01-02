import { afterEach, beforeEach, expect, test, vi } from "vitest";
import shipped from "@/public/fixtures/example-wedding.knotwork.json";

vi.mock("idb-keyval", () => ({
  get: async () => undefined,
  set: async () => undefined,
  del: async () => undefined,
}));

const countVisit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/usage/count", () => ({ countVisit }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { isExampleWedding } = await import("@/lib/documents/mergeCloudDocument");
const { isWeddingEmpty, loadExampleWedding, startYourOwnWedding } = await import("./exampleWedding");
const { emptyKnotwork } = await import("@jfrusher/knotwork");
const { useCopies } = await import("@/lib/store/copies");

// The names come from the file couples load, so renaming the example there fails here.
const example = { event: { coupleNames: shipped.event.coupleNames }, guests: { g1: { id: "g1" } } };

beforeEach(() => {
  const doc = emptyKnotwork();
  useKnotworkStore.setState({
    status: "ready",
    error: null,
    raw: doc as unknown as Record<string, unknown>,
    doc,
    past: [],
    future: [],
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => example })) as unknown as typeof fetch,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("an untouched wedding is empty, and loads without asking anything", async () => {
  const confirmed = vi.fn(async () => false);

  expect(isWeddingEmpty()).toBe(true);
  await expect(loadExampleWedding(confirmed)).resolves.toBe("loaded");
  // Nothing to lose, so nothing to ask about.
  expect(confirmed).not.toHaveBeenCalled();
});

test("a wedding with guests in it is never replaced without a yes", async () => {
  const doc = { ...emptyKnotwork(), guests: { a: { id: "a" } } };
  useKnotworkStore.setState({ raw: doc as unknown as Record<string, unknown>, doc });
  expect(isWeddingEmpty()).toBe(false);
  await expect(loadExampleWedding(async () => false)).resolves.toBe("cancelled");
  // The refusal has to leave the document exactly as it was.
  expect(Object.keys(useKnotworkStore.getState().doc.guests)).toEqual(["a"]);
});

test("a wedding with only group shots planned is never replaced without a yes", async () => {
  const empty = emptyKnotwork();
  const doc = {
    ...empty,
    shots: { ...empty.shots, sections: [{ id: "s", name: "Family", shots: [{ id: "x", label: "Everyone", members: [], notes: "" }] }] },
  };
  useKnotworkStore.setState({ raw: doc as unknown as Record<string, unknown>, doc });
  const confirmed = vi.fn(async () => false);
  await expect(loadExampleWedding(confirmed)).resolves.toBe("cancelled");
  expect(confirmed).toHaveBeenCalled();
});

test("saying yes replaces it, without becoming an undo step", async () => {
  const doc = { ...emptyKnotwork(), guests: { a: { id: "a" } } };
  useKnotworkStore.setState({ raw: doc as unknown as Record<string, unknown>, doc, past: [] });
  await expect(loadExampleWedding(async () => true)).resolves.toBe("loaded");
  expect(useKnotworkStore.getState().doc.event.coupleNames).toBe("Alex & Sam");
  // Silent: offering to undo would offer to restore what the user was just
  // warned they were replacing.
  expect(useKnotworkStore.getState().past).toEqual([]);
  // What it replaced is kept, to put back from Settings.
  expect(useCopies.getState().copies.map((copy) => Object.keys(copy.document["guests"] as object))).toEqual([["a"]]);
});

test("the example is marked as the example, and the mark survives an edit", async () => {
  await loadExampleWedding(async () => true);
  expect(isExampleWedding(useKnotworkStore.getState().raw)).toBe(true);

  useKnotworkStore.getState().setSlice("guests", { g2: { id: "g2" } });
  expect(isExampleWedding(useKnotworkStore.getState().raw)).toBe(true);
});

test("starting your own leaves an empty wedding, keeps the example, and can be undone", async () => {
  const keep = vi.spyOn(useCopies.getState(), "keep").mockResolvedValue();
  await loadExampleWedding(async () => true);

  await startYourOwnWedding();

  const { raw } = useKnotworkStore.getState();
  expect(isExampleWedding(raw)).toBe(false);
  expect(isWeddingEmpty()).toBe(true);
  expect(keep).toHaveBeenCalledWith(expect.objectContaining({ exampleWedding: true }), expect.any(String));

  useKnotworkStore.getState().undo();
  expect(isExampleWedding(useKnotworkStore.getState().raw)).toBe(true);
});

test("the example is refused while the stored wedding is still loading: it only looks empty", async () => {
  useKnotworkStore.setState({ status: "loading", raw: {} });
  await expect(loadExampleWedding(async () => true)).rejects.toThrow("still loading");
  useKnotworkStore.setState({ status: "ready" });
});

// A supplier, a card design, a drawn room: none of these is counted by `isWeddingEmpty`, and the
// example is offered on the very pages where they are made.
test("what counts as empty is still kept, so nothing typed is lost to the example", async () => {
  const doc = { ...emptyKnotwork(), crew: { teams: [{ id: "t", name: "Flowers" }] } };
  useKnotworkStore.setState({ raw: doc as unknown as Record<string, unknown>, doc });
  useCopies.setState({ copies: [] });
  const keep = vi.spyOn(useCopies.getState(), "keep").mockResolvedValue();

  await expect(loadExampleWedding(async () => false)).resolves.toBe("loaded");

  expect(keep).toHaveBeenCalledWith(expect.objectContaining({ crew: doc.crew }), expect.any(String));
  keep.mockRestore();
});

test("opening the example is counted, and saying no is not", async () => {
  countVisit.mockClear();
  useKnotworkStore.setState({ raw: example });
  await loadExampleWedding(async () => false);
  expect(countVisit).not.toHaveBeenCalled();
  await loadExampleWedding(async () => true);
  expect(countVisit).toHaveBeenCalledExactlyOnceWith("example-opened", true);
});
