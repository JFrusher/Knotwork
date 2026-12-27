import { afterEach, beforeEach, expect, test, vi } from "vitest";

/*
 * Signing in, across reloads.
 *
 * IndexedDB is a Map here rather than a stub that always reads empty, so a
 * "reload" re-reads exactly what the last session stored — the only way to see
 * what survives one.
 */
const idb = new Map<string, unknown>();
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => void idb.set(key, structuredClone(settle(structuredClone(idb.get(key)), ...besides.map((other) => idb.get(other))))),
}));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(idb.get(key)),
  set: async (key: string, value: unknown) => void idb.set(key, structuredClone(value)),
  del: async (key: string) => void idb.delete(key),
  setMany: async (entries: Array<[string, unknown]>) => entries.forEach(([key, value]) => idb.set(key, structuredClone(value))),
  keys: async () => [...idb.keys()],
}));

const server = {
  /** Runs while the list of weddings is on its way. */
  whileListing: null as (() => void) | null,
  reachable: true,
  offline: false,
  weddings: [{ weddingId: "w1", role: "partner" }] as Array<{ weddingId: string; role: string }>,
  weddingId: "w1",
  document: null as Record<string, unknown> | null,
  version: 0,
  /** Every other wedding the account is on, by id. */
  others: {} as Record<string, { document: Record<string, unknown> | null; version: number }>,
};
const pushDocumentMock = vi.fn(async (document: unknown, expectedVersion: number) => {
  if (expectedVersion !== server.version) {
    return { ok: false as const, reason: "conflict" as const, version: server.version, document: server.document };
  }
  server.document = structuredClone(document) as Record<string, unknown>;
  server.version += 1;
  return { ok: true as const, version: server.version, warnings: [] };
});
// The transport is faked; the link it stores is the real one, in the Map.
vi.mock("@/lib/documents/cloudSync", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/documents/cloudSync")>()),
  fetchWeddings: async () => {
    server.whileListing?.();
    return server.reachable
      ? { ok: true, weddings: server.weddings.map((w) => ({ names: "", date: "", ...w })) }
      : { ok: false, reason: server.offline ? "unreachable" : "unavailable" };
  },
  fetchCloudDocument: async (weddingId: string) => {
    if (!server.reachable) return { ok: false, reason: server.offline ? "unreachable" : "unavailable" };
    const held = weddingId === server.weddingId ? server : server.others[weddingId];
    return { ok: true, document: structuredClone(held?.document ?? null), version: held?.version ?? 0, weddingId };
  },
  pushDocument: async (weddingId: string, document: unknown, expectedVersion: number) => {
    if (server.offline) return { ok: false, reason: "queued" };
    if (weddingId === server.weddingId) return pushDocumentMock(document, expectedVersion);
    const held = (server.others[weddingId] ??= { document: null, version: 0 });
    if (expectedVersion !== held.version) return { ok: false, reason: "conflict", version: held.version, document: held.document };
    held.document = structuredClone(document) as Record<string, unknown>;
    held.version += 1;
    return { ok: true, version: held.version, warnings: [] };
  },
}));
vi.mock("@/lib/documents/assets", () => ({ syncAssets: async () => ({ uploaded: 0, downloaded: 0 }) }));

const { useKnotworkStore, flushPersist, STORAGE_KEY } = await import("./useKnotworkStore");
const { COPIES_KEY } = await import("./copies");
const { openWedding } = await import("./openWedding");
const { weddingToOpen } = await import("./useKnotworkStore");
const { emptyKnotwork } = await import("@jfrusher/knotwork");

type Raw = Record<string, unknown>;
const wedding = (couple: string, guests: Record<string, { id: string; firstName: string }>): Raw => {
  const doc = emptyKnotwork();
  return { ...doc, event: { ...doc.event, coupleNames: couple }, guests } as unknown as Raw;
};

/**
 * A fresh tab: nothing in memory, everything read back from storage.
 *
 * Nothing is flushed first — that would write this tab's in-memory document
 * over whatever a test just put in storage. Each session flushes its own
 * edits before it ends.
 */
async function reload() {
  const doc = emptyKnotwork();
  useKnotworkStore.setState({
    status: "idle",
    error: null,
    raw: doc as unknown as Raw,
    doc,
    past: [],
    future: [],
    cloudStatus: "disabled",
    cloudVersion: null,
    cloudAgreed: {},
    cloudConflicts: [],
    cloudError: null,
    weddingId: null,
    cloudChoice: null,
  });
  await useKnotworkStore.getState().hydrate();
  await useKnotworkStore.getState().startCloudSync();
  await flushPersist();
}

const guestsOnDevice = () => Object.keys((useKnotworkStore.getState().raw["guests"] ?? {}) as object);

beforeEach(() => {
  idb.clear();
  pushDocumentMock.mockClear();
  Object.assign(server, {
    whileListing: null,
    reachable: true,
    offline: false,
    weddings: [{ weddingId: "w1", role: "partner" }],
    weddingId: "w1",
    document: null,
    version: 0,
    others: {},
  });
});

afterEach(async () => {
  await flushPersist();
});

test("signing in on a device with its own wedding does not replace it without asking", async () => {
  idb.set(STORAGE_KEY, wedding("Robin & Kit", { r1: { id: "r1", firstName: "Robin" } }));
  server.document = wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" } });
  server.version = 7;

  await reload();

  expect(guestsOnDevice()).toEqual(["r1"]);
  expect((idb.get(STORAGE_KEY) as Raw)["guests"]).toHaveProperty("r1");
  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudStatus).toBe("choosing");
});

async function twoWeddings() {
  idb.set(STORAGE_KEY, wedding("Robin & Kit", { r1: { id: "r1", firstName: "Robin" } }));
  server.document = wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" } });
  server.version = 7;
  await reload();
}

const kept = () => (idb.get(COPIES_KEY) as Array<{ document: Raw }> | undefined) ?? [];

test("choosing the account's wedding keeps this device's as a copy", async () => {
  await twoWeddings();
  await useKnotworkStore.getState().chooseWedding("account");
  await flushPersist();

  expect(guestsOnDevice()).toEqual(["a1"]);
  expect(kept().map((copy) => Object.keys(copy.document["guests"] as object))).toEqual([["r1"]]);
  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");

  // And the device now knows it belongs to this wedding: no question next time.
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(guestsOnDevice()).toEqual(["a1"]);
});

test("choosing this device's wedding keeps the account's as a copy, and sends this one up", async () => {
  await twoWeddings();
  await useKnotworkStore.getState().chooseWedding("device");
  await flushPersist();

  expect(kept().map((copy) => Object.keys(copy.document["guests"] as object))).toEqual([["a1"]]);
  expect(Object.keys(server.document!["guests"] as object)).toEqual(["r1"]);
  expect(server.version).toBe(8);

  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(guestsOnDevice()).toEqual(["r1"]);
});

test("if the account's wedding moved while the question was open, it is asked again about what it holds now", async () => {
  await twoWeddings();
  // The partner saves while this device is still deciding.
  server.document = wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" }, a3: { id: "a3", firstName: "Jo" } });
  server.version = 8;

  await useKnotworkStore.getState().chooseWedding("device");

  const state = useKnotworkStore.getState();
  expect(state.cloudStatus).toBe("choosing");
  expect(Object.keys(state.cloudChoice!.document["guests"] as object)).toEqual(["a1", "a3"]);
  expect(state.cloudConflicts).toEqual([]);
  expect(guestsOnDevice()).toEqual(["r1"]);
});

test("keeping this device's wedding while the account is out of reach changes nothing, and keeps asking", async () => {
  await twoWeddings();
  server.offline = true;

  await useKnotworkStore.getState().chooseWedding("device");

  const state = useKnotworkStore.getState();
  expect(state.cloudStatus).toBe("choosing");
  expect(state.cloudError).toMatch(/nothing has changed/);
  expect(kept()).toEqual([]);
  expect(guestsOnDevice()).toEqual(["r1"]);
});

test("nothing is asked when this device has nothing to lose", async () => {
  server.document = wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" } });
  server.version = 2;
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(guestsOnDevice()).toEqual(["a1"]);
});

test("nothing is asked when the account has nothing to lose", async () => {
  idb.set(STORAGE_KEY, wedding("Robin & Kit", { r1: { id: "r1", firstName: "Robin" } }));
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(Object.keys(server.document!["guests"] as object)).toEqual(["r1"]);
});

test("an edit made offline goes up on reconnect as a merge, not a conflict over everything", async () => {
  server.document = wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" } });
  server.version = 3;
  await reload();

  server.offline = true;
  server.reachable = false;
  await reload();
  const guests = useKnotworkStore.getState().raw["guests"] as Raw;
  useKnotworkStore.getState().setSlice("guests", { ...guests, a2: { id: "a2", firstName: "Sam" } });
  await flushPersist();

  server.offline = false;
  server.reachable = true;
  await useKnotworkStore.getState().syncToCloud();

  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(Object.keys(server.document!["guests"] as object).sort()).toEqual(["a1", "a2"]);
});

test("an edit made while the account could not be reached survives the next sign-in", async () => {
  server.document = wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" } });
  server.version = 3;
  await reload();
  expect(guestsOnDevice()).toEqual(["a1"]);

  server.reachable = false;
  await reload();
  const guests = useKnotworkStore.getState().raw["guests"] as Raw;
  useKnotworkStore.getState().setSlice("guests", { ...guests, a2: { id: "a2", firstName: "Sam" } });
  await flushPersist();

  server.reachable = true;
  await reload();

  expect(guestsOnDevice().sort()).toEqual(["a1", "a2"]);
});

// Many weddings --------------------------------------------------------------

const names = () => (useKnotworkStore.getState().raw["event"] as { coupleNames: string }).coupleNames;

function plannerWithClients() {
  server.weddings = [
    { weddingId: "c1", role: "planner" },
    { weddingId: "c2", role: "planner" },
  ];
  server.weddingId = "none";
  server.others = {
    c1: { document: wedding("Alex & Sam", { a1: { id: "a1", firstName: "Alex" } }), version: 3 },
    c2: { document: wedding("Robin & Kit", { r1: { id: "r1", firstName: "Robin" } }), version: 5 },
  };
}

test("which wedding opens: the one opened here, then the one last synced, then the couple's own, then the only one", () => {
  const link = { weddingId: "b", version: 1, agreed: {} };
  const list = (...ids: string[]) => ids.map((weddingId, i) => ({ weddingId, role: i === 0 ? ("partner" as const) : ("planner" as const), names: "", date: "" }));
  expect(weddingToOpen(list("a", "b", "c"), "c", link)).toBe("c");
  expect(weddingToOpen(list("a", "b", "c"), null, link)).toBe("b");
  expect(weddingToOpen(list("a", "b", "c"), "gone", null)).toBe("a");
  expect(weddingToOpen(list("a"), null, null)).toBe("a");
  expect(weddingToOpen(list("x", "y").map((w) => ({ ...w, role: "planner" as const })), null, null)).toBeNull();
});

test("a planner with several clients and none opened here is not handed one", async () => {
  plannerWithClients();
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("disabled");
  expect(names()).toBe("");
});

test("opening a client's wedding brings it to this device", async () => {
  plannerWithClients();
  await reload();
  await openWedding("c2");
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(names()).toBe("Robin & Kit");
});

test("switching between clients is a swap: each comes back exactly as it was, edits not yet sent included", async () => {
  plannerWithClients();
  await openWedding("c1");
  await reload();

  // An edit that never reached the account before the switch.
  server.offline = true;
  const guests = useKnotworkStore.getState().raw["guests"] as Raw;
  useKnotworkStore.getState().setSlice("guests", { ...guests, a2: { id: "a2", firstName: "Sam" } });
  await flushPersist();
  server.offline = false;

  await openWedding("c2");
  await reload();
  expect(names()).toBe("Robin & Kit");

  await openWedding("c1");
  await reload();
  expect(names()).toBe("Alex & Sam");
  expect(guestsOnDevice().sort()).toEqual(["a1", "a2"]);
  // And the edit went up once this wedding was open again.
  expect(Object.keys(server.others["c1"]!.document!["guests"] as object).sort()).toEqual(["a1", "a2"]);
  // Nothing was asked, and nothing was kept as a copy: a swap is not a replacement.
  expect(kept()).toEqual([]);
});

test("a wedding on this device that no account holds is asked about, not put aside, when another is opened", async () => {
  plannerWithClients();
  idb.set(STORAGE_KEY, wedding("Jo & Lee", { j1: { id: "j1", firstName: "Jo" } }));
  await openWedding("c1");
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("choosing");
  expect(names()).toBe("Jo & Lee");
});

test("a new, empty client wedding does not silently take the planner's own unlinked work", async () => {
  server.weddings = [{ weddingId: "c1", role: "planner" }];
  server.weddingId = "c1";
  idb.set(STORAGE_KEY, wedding("Jo & Lee", { j1: { id: "j1", firstName: "Jo" } }));
  await openWedding("c1");
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("choosing");
  expect(server.document).toBeNull();
});

test("a second page left open closes too, after the first has forgotten the wedding", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  server.weddings = [{ weddingId: "w1", role: "planner" }];
  server.document = wedding("Ann & Al", { a1: { id: "a1", firstName: "Ann" } });
  server.version = 1;
  await openWedding("w1");
  await reload();

  server.weddings = [];
  await openWedding("none");
  await useKnotworkStore.getState().startCloudSync();
  expect(assign).toHaveBeenCalledWith("/open/none?next=/weddings");
  vi.unstubAllGlobals();
});

test("someone taken off their only wedding no longer has it on the screen", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  server.weddings = [{ weddingId: "w1", role: "planner" }];
  server.document = wedding("Ann & Al", { a1: { id: "a1", firstName: "Ann" } });
  server.version = 1;
  await openWedding("w1");
  await reload();
  expect(guestsOnDevice()).toEqual(["a1"]);

  server.weddings = [];
  await reload();
  expect(assign).toHaveBeenCalledWith("/open/none?next=/weddings");

  // What `/open` then does, and the next page load.
  await openWedding("none");
  await reload();
  expect(guestsOnDevice()).toEqual([]);
  expect(assign).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});

test("a client who removes their planner is never offered to the next client's wedding", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  server.weddings = [{ weddingId: "w1", role: "planner" }, { weddingId: "w2", role: "planner" }];
  server.document = wedding("Ann & Al", { a1: { id: "a1", firstName: "Ann" } });
  server.version = 1;
  server.others["w2"] = { document: wedding("Bea & Ben", { b1: { id: "b1", firstName: "Bea" } }), version: 1 };
  await openWedding("w1");
  await reload();

  // Ann & Al take the planner off their wedding.
  server.weddings = [{ weddingId: "w2", role: "planner" }];
  await reload();

  expect(useKnotworkStore.getState().cloudStatus).not.toBe("choosing");
  expect(assign).toHaveBeenCalledWith("/open/w2");

  // What `/open` then does, and the next page load.
  await openWedding("w2");
  await reload();
  expect(guestsOnDevice()).toEqual(["b1"]);
  expect(server.others["w2"]?.document?.["guests"]).not.toHaveProperty("a1");
  vi.unstubAllGlobals();
});

test("changes not yet sent come back after someone else signs in here and out again", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  server.document = wedding("Ann & Al", { a1: { id: "a1", firstName: "Ann" } });
  server.version = 1;
  await reload();
  // Signed out with a change the account never got.
  const link = idb.get("knotwork.cloud.link");
  idb.set(STORAGE_KEY, wedding("Ann & Al", { a1: { id: "a1", firstName: "Ann" }, a2: { id: "a2", firstName: "Bo" } }));
  idb.set("knotwork.cloud.link", link);

  // The wrong account, with no wedding.
  server.weddings = [];
  await reload();
  expect(assign).toHaveBeenLastCalledWith("/open/none?next=/weddings");
  await openWedding("none");
  await reload();
  expect(guestsOnDevice()).toEqual([]);

  // The right one again.
  server.weddings = [{ weddingId: "w1", role: "partner" }];
  await reload();
  expect(assign).toHaveBeenLastCalledWith("/open/w1");
  await openWedding("w1");
  await reload();
  expect(guestsOnDevice()).toEqual(["a1", "a2"]);
  expect(server.document?.["guests"]).toHaveProperty("a2");
  vi.unstubAllGlobals();
});

test.each(["partner", "assistant"])("a guest a %s adds while the wedding is still opening joins it, and nothing is asked", async (role) => {
  server.weddings = [{ weddingId: "w1", role }];
  server.document = wedding("Ann & Al", { a1: { id: "a1", firstName: "Ann" } });
  server.version = 1;
  server.whileListing = () => useKnotworkStore.getState().setSlice("guests", { z1: { id: "z1", firstName: "Zed" } }, { label: "adding a guest" });
  await reload();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(guestsOnDevice().sort()).toEqual(["a1", "z1"]);
  expect(Object.keys(server.document?.["guests"] as object).sort()).toEqual(["a1", "z1"]);
  expect((server.document!["event"] as Raw)["coupleNames"]).toBe("Ann & Al");
});
