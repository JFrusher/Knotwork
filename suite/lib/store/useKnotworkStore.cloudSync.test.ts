import { afterEach, beforeEach, expect, test, vi } from "vitest";

const idbSetMock = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => idbSetMock(key, settle(undefined)),
}));
vi.mock("idb-keyval", () => ({
  get: async () => undefined,
  set: (...args: unknown[]) => idbSetMock(...args),
  del: async () => undefined,
}));

const pushDocumentMock = vi.fn();
const linkMock = vi.fn(async () => null as unknown);
const fetchCloudDocumentMock = vi.fn();
const fetchWeddingsMock = vi.fn();
vi.mock("@/lib/documents/cloudSync", () => ({
  LINK_KEY: "knotwork.cloud.link",
  fetchWeddings: () => fetchWeddingsMock(),
  fetchCloudDocument: (...args: unknown[]) => fetchCloudDocumentMock(...args),
  pushDocument: (...args: unknown[]) => pushDocumentMock(...args),
  readLink: () => linkMock(),
  writeLink: async () => undefined,
}));
const isAsideMock = vi.fn(async () => false);
const openChoiceMock = vi.fn(async () => null as string | null);
vi.mock("./openWedding", () => ({ OPEN_KEY: "knotwork.cloud.open", isAside: () => isAsideMock(), readOpenChoice: () => openChoiceMock() }));

// Mocked rather than left to run: the real module reaches for browserClient
// and IndexedDB, and *when* it is called is the assertion in two tests below.
const syncAssetsMock = vi.fn(async (_weddingId: string) => ({ uploaded: 0, downloaded: 0, unsent: 0 }));
vi.mock("@/lib/documents/assets", () => ({
  syncAssets: (weddingId: string) => syncAssetsMock(weddingId),
}));

const { useKnotworkStore, flushPersist } = await import("./useKnotworkStore");
const { emptyKnotwork } = await import("@jfrusher/knotwork");
const { fingerprintParts } = await import("@/lib/documents/mergeCloudDocument");
const { fingerprint } = await import("@/lib/documents/fingerprint");
const { checkCrossSlice } = await import("@/lib/documents/crossSliceValidation");
const { publishDay, readTimeline } = await import("@/lib/model/slices");

/** Long enough for the 250ms cloud-push timer, and the push it ends in, to run. */
const PAST_THE_PERSIST_DELAY_MS = 400;
const settle = () => new Promise((resolve) => setTimeout(resolve, PAST_THE_PERSIST_DELAY_MS));

// resolveConflicts and replaceDocument both schedule a real, un-awaited
// cloud-push timer. Left pending, it fires mid-way through a later test with
// whatever mock the *next* test happened to configure - flushing it here
// cancels that timer before it can fire against a stale mock.
afterEach(async () => {
  await flushPersist();
});

beforeEach(() => {
  pushDocumentMock.mockReset();
  linkMock.mockReset();
  linkMock.mockResolvedValue(null);
  fetchCloudDocumentMock.mockReset();
  fetchWeddingsMock.mockReset();
  // The couple's own wedding, and nothing else: which wedding to open is
  // tested with the rest of signing in, in signingIn.test.ts.
  fetchWeddingsMock.mockResolvedValue({ ok: true, weddings: [{ weddingId: "w1", role: "partner", names: "", date: "" }] });
  useKnotworkStore.setState({ assetsUnsent: false });
  syncAssetsMock.mockClear();
  const doc = emptyKnotwork();
  useKnotworkStore.setState({
    status: "ready",
    error: null,
    raw: doc as unknown as Record<string, unknown>,
    doc,
    past: [],
    future: [],
    cloudStatus: "disabled",
    cloudVersion: null,
    cloudConflicts: [],
    cloudAgreed: {},
    cloudError: null,
    cloudUnstarted: false,
    away: false,
    weddingId: "w1",
    cloudChoice: null,
  });
});

test("startCloudSync stays disabled when the cloud reports unavailable", async () => {
  fetchWeddingsMock.mockResolvedValue({ ok: false, reason: "unavailable" });
  await useKnotworkStore.getState().startCloudSync();
  expect(useKnotworkStore.getState().cloudStatus).toBe("disabled");
});

test("startCloudSync adopts the cloud document without creating an undo entry", async () => {
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: emptyKnotwork(), version: 4 });
  await useKnotworkStore.getState().startCloudSync();
  const state = useKnotworkStore.getState();
  expect(state.cloudStatus).toBe("idle");
  expect(state.cloudVersion).toBe(4);
  expect(state.past).toEqual([]);
  expect(Object.keys(state.cloudAgreed).length).toBeGreaterThan(0);
});

test("a rejected write surfaces per-slice conflicts, not an auto-merge", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: { ...base, event: { coupleNames: "mine" } },
  });
  pushDocumentMock.mockResolvedValue({
    ok: false,
    reason: "conflict",
    version: 2,
    document: { ...base, event: { coupleNames: "theirs" } },
  });
  await useKnotworkStore.getState().syncToCloud();
  const state = useKnotworkStore.getState();
  expect(state.cloudStatus).toBe("conflict");
  expect(state.cloudConflicts).toEqual([
    { key: "event", slice: "event", mine: { coupleNames: "mine" }, theirs: { coupleNames: "theirs" } },
  ]);
  // The conflicting slice keeps the local value until resolved.
  expect((state.raw as Record<string, unknown>).event).toEqual({ coupleNames: "mine" });
});

test.each([
  [401, "You are signed out, so the cloud did not save this."],
  [429, "Saving too often for the cloud. It is sent again in a minute."],
  [500, "The cloud could not save this wedding."],
])("a refused push (%i) says why instead of claiming the cloud is unreachable", async (status, message) => {
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1 });
  pushDocumentMock.mockResolvedValue({ ok: false, reason: "unavailable", status });
  await useKnotworkStore.getState().syncToCloud();
  const state = useKnotworkStore.getState();
  expect(state.cloudStatus).toBe("error");
  expect(state.cloudError).toBe(message);
});

test("a rejected write with no actual slice overlap resolves itself and re-pushes", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: { ...base, guests: { g1: { id: "g1" } } },
  });
  pushDocumentMock
    .mockResolvedValueOnce({
      ok: false,
      reason: "conflict",
      version: 2,
      document: { ...base, seating: { t1: { id: "t1" } } },
    })
    .mockResolvedValueOnce({ ok: true, version: 3, warnings: [] });

  await useKnotworkStore.getState().syncToCloud();

  const state = useKnotworkStore.getState();
  expect(state.cloudConflicts).toEqual([]);
  expect(state.cloudStatus).toBe("idle");
  expect(state.cloudVersion).toBe(3);
  expect((state.raw as Record<string, unknown>).guests).toEqual({ g1: { id: "g1" } });
  expect((state.raw as Record<string, unknown>).seating).toEqual({ t1: { id: "t1" } });
  expect(pushDocumentMock).toHaveBeenCalledTimes(2);
});

test("resolveConflicts(theirs) applies the server's slice and clears that conflict", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "conflict",
    cloudVersion: 2,
    cloudAgreed: fingerprintParts(base),
    cloudConflicts: [{ key: "event", slice: "event", mine: { coupleNames: "mine" }, theirs: { coupleNames: "theirs" } }],
    raw: { ...base, event: { coupleNames: "mine" } },
  });

  useKnotworkStore.getState().resolveConflicts(["event"], "theirs");

  const state = useKnotworkStore.getState();
  expect(state.cloudConflicts).toEqual([]);
  expect((state.raw as Record<string, unknown>).event).toEqual({ coupleNames: "theirs" });
});

test("resolveConflicts(mine) drops the conflict and keeps the local slice", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "conflict",
    cloudVersion: 2,
    cloudAgreed: fingerprintParts(base),
    cloudConflicts: [{ key: "event", slice: "event", mine: { coupleNames: "mine" }, theirs: { coupleNames: "theirs" } }],
    raw: { ...base, event: { coupleNames: "mine" } },
  });

  useKnotworkStore.getState().resolveConflicts(["event"], "mine");

  const state = useKnotworkStore.getState();
  expect(state.cloudConflicts).toEqual([]);
  expect((state.raw as Record<string, unknown>).event).toEqual({ coupleNames: "mine" });
});

test("pullFromCloud takes a slice that only changed on the server", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: base,
  });
  fetchCloudDocumentMock.mockResolvedValue({
    ok: true,
    weddingId: "w1",
    document: { ...base, guests: { g1: { id: "g1" } } },
    version: 2,
  });
  // A clean pull with nothing left in conflict re-pushes to confirm the
  // merge (fire-and-forget, see pullFromCloud) - same version back, so the
  // assertion below holds regardless of whether that push lands before it.
  pushDocumentMock.mockResolvedValue({ ok: true, version: 2, warnings: [] });

  await useKnotworkStore.getState().pullFromCloud();

  const state = useKnotworkStore.getState();
  expect((state.raw as Record<string, unknown>).guests).toEqual({ g1: { id: "g1" } });
  expect(state.cloudVersion).toBe(2);
  expect(state.cloudConflicts).toEqual([]);
});

test("a partner's change to one guest and this device's to another both stand, with nothing to choose", async () => {
  const guests = { ada: { id: "ada", firstName: "Ada", rsvpStatus: "pending" }, alan: { id: "alan", firstName: "Alan", rsvpStatus: "pending" } };
  const base = { ...(emptyKnotwork() as unknown as Record<string, unknown>), guests };
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: { ...base, guests: { ...guests, ada: { ...guests.ada, rsvpStatus: "confirmed" } } },
  });
  fetchCloudDocumentMock.mockResolvedValue({
    ok: true,
    weddingId: "w1",
    document: { ...base, guests: { ...guests, alan: { ...guests.alan, rsvpStatus: "declined" } } },
    version: 2,
  });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 3, warnings: [] });

  await useKnotworkStore.getState().pullFromCloud();

  const state = useKnotworkStore.getState();
  expect(state.cloudConflicts).toEqual([]);
  expect(state.cloudStatus).not.toBe("conflict");
  expect((state.raw as { guests: typeof guests }).guests).toMatchObject({
    ada: { rsvpStatus: "confirmed" },
    alan: { rsvpStatus: "declined" },
  });
  // Both edits go up together.
  await vi.waitFor(() => expect(pushDocumentMock).toHaveBeenCalled());
  const pushed = pushDocumentMock.mock.calls.at(-1)![1] as { guests: typeof guests };
  expect(pushed.guests).toMatchObject({ ada: { rsvpStatus: "confirmed" }, alan: { rsvpStatus: "declined" } });
});

test("pullFromCloud does nothing when the server version hasn't moved", async () => {
  const raw = useKnotworkStore.getState().raw;
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 5 });
  // fetchCloudDocument has no way to report a version without a round trip,
  // so pullFromCloud always calls it - the "hasn't moved" short-circuit is
  // the version-equality check right after the response comes back.
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: raw, version: 5 });
  await useKnotworkStore.getState().pullFromCloud();
  const state = useKnotworkStore.getState();
  expect(state.cloudVersion).toBe(5);
  expect(state.raw).toEqual(raw);
});

test("syncToCloud does nothing at all while cloud sync is disabled", async () => {
  await useKnotworkStore.getState().syncToCloud();
  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudStatus).toBe("disabled");
});

test("startCloudSync pushes the local wedding up on first sign-in, when the cloud has nothing yet", async () => {
  // The bug this covers: a wedding built entirely offline, then signed into.
  // fetchCloudDocument correctly reports `document: null` -- nothing has ever
  // been saved for this account -- and startCloudSync used to just go idle,
  // leaving the local wedding stranded until the next edit. Exporting from
  // the account page then answered "Nothing has been saved to your account
  // yet.", which was true of the server and false of what the user actually
  // had open.
  const guests = { g1: { id: "g1", firstName: "Charis" } };
  useKnotworkStore.setState((state) => ({
    raw: { ...state.raw, guests },
    doc: { ...state.doc, guests } as never,
  }));

  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: null, version: 0 });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 1, warnings: [] });

  await useKnotworkStore.getState().startCloudSync();

  expect(pushDocumentMock).toHaveBeenCalledWith(
    "w1",
    expect.objectContaining({ guests }),
    0,
  );
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  expect(useKnotworkStore.getState().cloudVersion).toBe(1);
  expect(Object.keys(useKnotworkStore.getState().cloudAgreed).length).toBeGreaterThan(0);
});

/**
 * The one test that crosses every task boundary this feature was built
 * across: the store's conflict handling, the real 250ms cloud-push
 * timer, and `toolGeneration`'s remount signal.
 *
 * Deliberately on real timers. Both bugs it covers lived *in* the timer:
 * every existing test either flushed it away or never reached it, so a
 * conflict that quietly resolved itself as "keep mine" a quarter of a second
 * after being surfaced went unnoticed through seven task reviews.
 */
test("a surfaced conflict pushes nothing until it is resolved, then pushes the resolved value", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: { ...base, event: { coupleNames: "mine" } },
  });
  pushDocumentMock.mockResolvedValue({
    ok: false,
    reason: "conflict",
    version: 2,
    document: { ...base, event: { coupleNames: "theirs" } },
  });

  await useKnotworkStore.getState().syncToCloud();
  expect(useKnotworkStore.getState().cloudStatus).toBe("conflict");
  expect(pushDocumentMock).toHaveBeenCalledTimes(1);

  // The conflict path calls replaceDocument, which schedules a persist, which
  // ends in a push. Let it run.
  await settle();

  expect(pushDocumentMock).toHaveBeenCalledTimes(1);
  expect(useKnotworkStore.getState().cloudStatus).toBe("conflict");
  expect(useKnotworkStore.getState().cloudConflicts).toEqual([
    { key: "event", slice: "event", mine: { coupleNames: "mine" }, theirs: { coupleNames: "theirs" } },
  ]);
  expect((useKnotworkStore.getState().raw as Record<string, unknown>).event).toEqual({
    coupleNames: "mine",
  });

  pushDocumentMock.mockResolvedValue({ ok: true, version: 3, warnings: [] });
  useKnotworkStore.getState().resolveConflicts(["event"], "theirs");

  await settle();

  expect(pushDocumentMock).toHaveBeenCalledTimes(2);
  expect(pushDocumentMock.mock.calls[1][1]).toMatchObject({
    event: { coupleNames: "theirs" },
  });
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
});

test("pullFromCloud waits for a baseline instead of merging against an empty one", async () => {
  // Where startCloudSync leaves things when its first fetch was unreachable.
  // With nothing agreed, every slice reads as changed-on-both-sides.
  useKnotworkStore.setState({ cloudStatus: "error", cloudVersion: null, cloudAgreed: {} });
  fetchWeddingsMock.mockResolvedValue({ ok: false, reason: "unreachable" });

  await useKnotworkStore.getState().pullFromCloud();

  // It starts again from the list of weddings, and merges nothing.
  expect(fetchWeddingsMock).toHaveBeenCalled();
  expect(fetchCloudDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudConflicts).toEqual([]);
});

test("pullFromCloud merges against the document as it is when the fetch lands", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: base,
  });
  fetchCloudDocumentMock.mockImplementation(async () => {
    // The user types while the request is in flight. Merging against the
    // snapshot taken before the fetch discards this, and then pushes the
    // discard.
    useKnotworkStore.setState({
      raw: { ...useKnotworkStore.getState().raw, event: { coupleNames: "typed mid-fetch" } },
    });
    return { ok: true, weddingId: "w1", document: { ...base, guests: { g1: { id: "g1" } } }, version: 2 };
  });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 3, warnings: [] });

  await useKnotworkStore.getState().pullFromCloud();

  const raw = useKnotworkStore.getState().raw as Record<string, unknown>;
  expect(raw.event).toEqual({ coupleNames: "typed mid-fetch" });
  expect(raw.guests).toEqual({ g1: { id: "g1" } });
});

test("a pull that brings back nothing new neither replaces the document nor pushes", async () => {
  // Two tabs open: this is our own write coming back at a moved version.
  // Replacing anyway hands every page a new document for nothing, and pushing
  // it back is what made the two tabs bounce the document between them forever.
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: base,
  });
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: base, version: 2 });

  await useKnotworkStore.getState().pullFromCloud();

  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().raw).toBe(base);
  expect(useKnotworkStore.getState().cloudVersion).toBe(2);
});

test("a successful push records agreement on what was pushed, not on a later edit", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: { ...base, event: { coupleNames: "pushed" } },
  });
  pushDocumentMock.mockImplementation(async () => {
    // Typed while the push is in flight — the server never saw this.
    useKnotworkStore.setState({
      raw: { ...useKnotworkStore.getState().raw, event: { coupleNames: "typed during the push" } },
    });
    return { ok: true, version: 2, warnings: [] };
  });

  await useKnotworkStore.getState().syncToCloud();

  // Recording the newer value as agreed would make the next merge read this
  // slice as unchanged here, and silently take the partner's value over it.
  expect(useKnotworkStore.getState().cloudAgreed.event).toBe(
    fingerprint({ coupleNames: "pushed" }),
  );
});

test("assets sync on a pull, not on every document push", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: base,
    weddingId: "w1",
  });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 2, warnings: [] });

  // A push happens after every debounced edit burst. Fonts and artwork only
  // change on upload, so listing the bucket and reading every blob out of
  // IndexedDB here costs a round trip per keystroke burst for nothing.
  await useKnotworkStore.getState().syncToCloud();
  expect(syncAssetsMock).not.toHaveBeenCalled();

  fetchCloudDocumentMock.mockResolvedValue({
    ok: true,
    weddingId: "w1",
    document: { ...base, guests: { g1: { id: "g1" } } },
    version: 3,
  });
  await useKnotworkStore.getState().pullFromCloud();
  expect(syncAssetsMock).toHaveBeenCalledWith("w1");
});

test("a pull refused for a wedding this account was taken off hands the decision back to a start", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const mine = { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } };
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(mine),
    raw: mine,
    weddingId: "w1",
  });
  fetchCloudDocumentMock.mockResolvedValue({ ok: false, reason: "unavailable" });
  fetchWeddingsMock.mockResolvedValue({ ok: true, weddings: [] });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });

  await useKnotworkStore.getState().pullFromCloud();
  vi.unstubAllGlobals();

  // The page leaves the wedding, and nothing on the device is touched.
  expect(assign).toHaveBeenCalledWith("/open/none?next=/weddings");
  expect(Object.keys(useKnotworkStore.getState().raw["guests"] as object)).toEqual(["r1"]);
});

test("a removed planner's second tab never puts that wedding into another client's", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const theirs = { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } };
  // The first tab has already moved this device on to w2, a client opened here before.
  linkMock.mockResolvedValue({ weddingId: "w2", version: 4, agreed: fingerprintParts(base) });
  // The connection drops at first: this tab must not take w2's link for its own.
  fetchWeddingsMock.mockResolvedValueOnce({ ok: false, reason: "unreachable" });
  fetchWeddingsMock.mockResolvedValue({ ok: true, weddings: [{ weddingId: "w2", role: "planner" }] });
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w2", document: base, version: 4 });
  useKnotworkStore.setState({ weddingId: "w1", raw: theirs });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });

  await useKnotworkStore.getState().startCloudSync();
  expect(useKnotworkStore.getState().weddingId).toBe("w1");
  await useKnotworkStore.getState().startCloudSync();
  // And the same for a planner still on both, whose other tab moved on.
  fetchWeddingsMock.mockResolvedValue({ ok: true, weddings: [{ weddingId: "w1", role: "planner" }, { weddingId: "w2", role: "planner" }] });
  await useKnotworkStore.getState().startCloudSync();
  vi.unstubAllGlobals();

  expect(assign.mock.calls).toEqual([["/open/w2"], ["/open/w2"]]);
  expect(pushDocumentMock).not.toHaveBeenCalled();
});

test("a page holding another tab's wedding never saves it into its own, once that wedding is gone", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  // This page opened w1; another tab opened w2 and saved, which put w2's guests on this page.
  linkMock.mockResolvedValue({ weddingId: "w2", version: 4, agreed: {} });
  useKnotworkStore.setState({ weddingId: "w1", raw: { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } } });
  fetchWeddingsMock.mockResolvedValue({ ok: true, weddings: [{ weddingId: "w1", role: "partner" }] });
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: null, version: 0 });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  await useKnotworkStore.getState().startCloudSync();
  vi.unstubAllGlobals();
  expect(assign).toHaveBeenCalledWith("/open/w1");
  expect(pushDocumentMock).not.toHaveBeenCalled();
});

test.each(["first", "retried"])("taken off the wedding while its first save is out, on a %s start, the page leaves it", async (start) => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  linkMock.mockResolvedValue(null);
  useKnotworkStore.setState({ weddingId: null, cloudVersion: null, cloudUnstarted: start === "retried", raw: { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } } });
  fetchWeddingsMock.mockResolvedValueOnce({ ok: true, weddings: [{ weddingId: "w1", role: "partner" }] });
  fetchWeddingsMock.mockResolvedValue({ ok: true, weddings: [] });
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: null, version: 0 });
  pushDocumentMock.mockImplementationOnce(async () => {
    await useKnotworkStore.getState().pullFromCloud();
    return { ok: false, reason: "unavailable", status: 403 };
  });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  await (start === "first" ? useKnotworkStore.getState().startCloudSync() : useKnotworkStore.getState().pullFromCloud());
  await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/open/none?next=/weddings"));
  vi.unstubAllGlobals();
});

test("another wedding opened in another tab while this one is fetched is never saved into it", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({ weddingId: null });
  fetchCloudDocumentMock.mockImplementation(async () => {
    openChoiceMock.mockResolvedValue("w2");
    useKnotworkStore.setState({ raw: { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } } });
    return { ok: true, weddingId: "w1", document: null, version: 0 };
  });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  await useKnotworkStore.getState().startCloudSync();
  vi.unstubAllGlobals();
  openChoiceMock.mockResolvedValue(null);
  expect(assign).toHaveBeenCalledWith("/open/w2");
  expect(pushDocumentMock).not.toHaveBeenCalled();
});

test("nothing is sent, fetched or moved on from while leaving, whatever a save already out answers", async () => {
  useKnotworkStore.setState({ away: "leaving", cloudStatus: "idle", cloudVersion: 1 });
  await useKnotworkStore.getState().pullFromCloud();
  await useKnotworkStore.getState().syncToCloud();
  await useKnotworkStore.getState().startCloudSync();
  expect(fetchCloudDocumentMock).not.toHaveBeenCalled();
  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(fetchWeddingsMock).not.toHaveBeenCalled();
});

test.each(["list", "document"])("a start already out when leaving begins neither moves the page on nor saves (waiting for the %s)", async (waiting) => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({ raw: { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } } });
  const leave = () => useKnotworkStore.setState({ away: "leaving" });
  if (waiting === "list") {
    fetchWeddingsMock.mockImplementation(async () => {
      leave();
      return { ok: true, weddings: [] };
    });
  }
  fetchCloudDocumentMock.mockImplementation(async () => {
    leave();
    return { ok: true, weddingId: "w1", document: null, version: 0 };
  });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  await useKnotworkStore.getState().startCloudSync();
  vi.unstubAllGlobals();
  expect(assign).not.toHaveBeenCalled();
  expect(pushDocumentMock).not.toHaveBeenCalled();
});

test("a start waiting on a copy put aside does not move a leaving page on", async () => {
  isAsideMock.mockImplementationOnce(async () => {
    useKnotworkStore.setState({ away: "leaving" });
    return true;
  });
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  await useKnotworkStore.getState().startCloudSync();
  vi.unstubAllGlobals();
  expect(assign).not.toHaveBeenCalled();
});

test("a pull answered while leaving never puts the wedding back on this device, unless leaving is refused", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base) });
  const theirs = { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } };
  fetchCloudDocumentMock.mockImplementation(async () => {
    useKnotworkStore.setState({ away: "leaving" });
    return { ok: true, weddingId: "w1", document: theirs, version: 2 };
  });
  idbSetMock.mockClear();
  await useKnotworkStore.getState().pullFromCloud();
  expect(idbSetMock).not.toHaveBeenCalled();

  useKnotworkStore.setState({ away: false });
  await settle();
  expect(idbSetMock).toHaveBeenCalledWith("knotwork.document", expect.objectContaining({ guests: theirs.guests }));
});

test("after a refused leave, a start sends what was typed meanwhile and takes in what was announced", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  linkMock.mockResolvedValue({ weddingId: "w1", version: 1, agreed: fingerprintParts(base) });
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base), away: "leaving" });
  useKnotworkStore.setState({ raw: { ...base, event: { coupleNames: "A" } } });
  await useKnotworkStore.getState().pullFromCloud();
  await useKnotworkStore.getState().syncToCloud();
  useKnotworkStore.setState({ away: false });
  const theirs = { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } };
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: theirs, version: 2 });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 3, warnings: [] });
  await useKnotworkStore.getState().startCloudSync();
  expect(pushDocumentMock).toHaveBeenCalledWith("w1", expect.objectContaining({ event: { coupleNames: "A" }, guests: theirs.guests }), 2);
});

test("a first save whose answer was lost asks nothing when tried again", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const raw = { ...base, guests: { r1: { id: "r1", firstName: "Robin" } } };
  useKnotworkStore.setState({ raw, cloudStatus: "queued" });
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: raw, version: 1 });
  await useKnotworkStore.getState().pullFromCloud();
  expect(useKnotworkStore.getState()).toMatchObject({ cloudStatus: "idle", cloudVersion: 1, cloudChoice: null });
});

test("startCloudSync does not push an empty wedding on first sign-in", async () => {
  // Nothing to lose here, and pushing an empty document would still be
  // correct -- but skipping it is one fewer network round trip for the
  // overwhelmingly common case of a brand-new account.
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: null, version: 0 });

  await useKnotworkStore.getState().startCloudSync();

  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
});

/** A server that applies the compare-and-set the way the real one does, after a network delay. */
function fakeServer(start: { version: number; document: Record<string, unknown> }) {
  const server = { ...start };
  pushDocumentMock.mockImplementation(async (_id: string, document: Record<string, unknown>, expected: number) => {
    // The server decides at once; the answer takes its time on the wire.
    const accepted = expected === server.version;
    if (accepted) {
      server.version += 1;
      server.document = document;
    }
    const answer = accepted
      ? { ok: true, version: server.version, warnings: [] }
      : { ok: false, reason: "conflict", version: server.version, document: server.document };
    await new Promise((resolve) => setTimeout(resolve, 100));
    return answer;
  });
  return server;
}

test("typing again while a push is in flight does not conflict with the push before it", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const server = fakeServer({ version: 1, document: base });
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base), raw: base });

  useKnotworkStore.setState({ raw: { ...base, event: { coupleNames: "A" } } });
  const first = useKnotworkStore.getState().syncToCloud();
  await new Promise((resolve) => setTimeout(resolve, 50));
  useKnotworkStore.setState({ raw: { ...base, event: { coupleNames: "AB" } } });
  const second = useKnotworkStore.getState().syncToCloud();
  await Promise.all([first, second]);
  await settle();

  const state = useKnotworkStore.getState();
  expect(state.cloudConflicts).toEqual([]);
  expect(state.cloudStatus).toBe("idle");
  expect(server.document.event).toEqual({ coupleNames: "AB" });
});

test("a refusal that arrives after a later save does not undo it, or ask to choose", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const server = fakeServer({ version: 1, document: base });
  // As on the wire: a refusal carries the whole wedding back, so it is the slow answer.
  const answer = pushDocumentMock.getMockImplementation()!;
  pushDocumentMock.mockImplementation(async (...args: unknown[]) => {
    const result = await answer(...args);
    if (!result.ok) await new Promise((resolve) => setTimeout(resolve, 200));
    return result;
  });
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base), raw: base });
  const type = (coupleNames: string) => {
    useKnotworkStore.setState({ raw: { ...base, event: { coupleNames } } });
    return useKnotworkStore.getState().syncToCloud();
  };

  const first = type("A");
  await new Promise((resolve) => setTimeout(resolve, 20));
  const second = type("AB");
  await new Promise((resolve) => setTimeout(resolve, 100)); // the first is answered, the second is not
  const third = type("ABC");
  await Promise.all([first, second, third]);
  await new Promise((resolve) => setTimeout(resolve, 600));

  const state = useKnotworkStore.getState();
  expect(state.cloudConflicts).toEqual([]);
  expect(state.raw["event"]).toEqual({ coupleNames: "ABC" });
  expect(server.document.event).toEqual({ coupleNames: "ABC" });
});

test("a partner's save announced while this device's push is in flight is still pulled", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const server = fakeServer({ version: 1, document: base });
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base), raw: base });
  fetchCloudDocumentMock.mockImplementation(async () => ({ ok: true, weddingId: "w1", document: server.document, version: server.version }));

  useKnotworkStore.setState({ raw: { ...base, event: { coupleNames: "mine" } } });
  const push = useKnotworkStore.getState().syncToCloud();
  await new Promise((resolve) => setTimeout(resolve, 50));
  // Our write has landed (v2) and the partner's followed (v3), but the answer to ours is still on its way.
  server.version = 3;
  server.document = { ...base, event: { coupleNames: "mine" }, guests: { g1: { name: "partner's" } } };
  await useKnotworkStore.getState().pullFromCloud();
  await push;
  await settle();

  expect((useKnotworkStore.getState().raw as Record<string, unknown>).guests).toEqual({ g1: { name: "partner's" } });
});

test("a pull that finds the cloud reachable and unchanged sends what waited offline", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const server = fakeServer({ version: 1, document: base });
  fetchCloudDocumentMock.mockImplementation(async () => ({ ok: true, weddingId: "w1", document: server.document, version: server.version }));
  // The `online` event fired before the network was really back, so the push failed and queued.
  useKnotworkStore.setState({
    cloudStatus: "queued",
    cloudVersion: 1,
    cloudAgreed: fingerprintParts(base),
    raw: { ...base, event: { coupleNames: "written offline" } },
  });

  await useKnotworkStore.getState().pullFromCloud();
  await settle();

  expect(server.document.event).toEqual({ coupleNames: "written offline" });
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
});

test("an 'unchanged' answer that lands after our own push moved the version does not wipe the wedding", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const raw = { ...base, guests: { g1: { id: "g1" } } };
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 5, cloudAgreed: fingerprintParts(raw), raw });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 7, warnings: [] });
  fetchCloudDocumentMock.mockImplementation(async () => {
    // Our own push is accepted while the pull is in flight: the version we hold is now 6.
    useKnotworkStore.setState({ cloudVersion: 6 });
    // The server read behind this answer was taken at v5: nothing newer than what we sent.
    return { ok: true, weddingId: "w1", document: undefined, version: 5 };
  });

  await useKnotworkStore.getState().pullFromCloud();
  await settle();

  expect((useKnotworkStore.getState().raw as Record<string, unknown>).guests).toEqual({ g1: { id: "g1" } });
  expect(pushDocumentMock).not.toHaveBeenCalled();
});

test("taking in a partner's save sends nothing back, since the account already holds it", async () => {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  const server = fakeServer({ version: 2, document: { ...base, guests: { g1: { id: "g1" } } } });
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base), raw: base });
  fetchCloudDocumentMock.mockImplementation(async () => ({ ok: true, weddingId: "w1", document: server.document, version: server.version }));

  await useKnotworkStore.getState().pullFromCloud();
  await settle();

  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudVersion).toBe(2);
});

test("a guest removed while offline is sent on the next start", async () => {
  const withGuest = { ...(emptyKnotwork() as unknown as Record<string, unknown>), guests: { g1: { id: "g1" }, g2: { id: "g2" } } };
  const removed = { ...withGuest, guests: { g1: { id: "g1" } } };
  const server = fakeServer({ version: 3, document: withGuest });
  fetchCloudDocumentMock.mockImplementation(async () => ({ ok: true, weddingId: "w1", document: server.document, version: server.version }));
  // The stored link says the two agreed on both guests at v3; this device has since removed g2.
  useKnotworkStore.setState({ raw: removed, cloudAgreed: {}, cloudVersion: null, cloudStatus: "disabled" });
  const link = { weddingId: "w1", version: 3, agreed: fingerprintParts(withGuest) };
  linkMock.mockResolvedValue(link);

  await useKnotworkStore.getState().startCloudSync();
  await settle();

  expect(server.document.guests).toEqual({ g1: { id: "g1" } });
});

test("undo takes back this device's change and leaves what a partner added since", async () => {
  const guest = (id: string, name: string) => ({ id, name });
  const base = { ...(emptyKnotwork() as unknown as Record<string, unknown>), guests: { a: guest("a", "Ann") } };
  useKnotworkStore.setState({ raw: base, cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base) });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 2 });
  useKnotworkStore.getState().setSlice("guests", { a: guest("a", "Annie") });
  await settle();
  const theirs = { ...useKnotworkStore.getState().raw, guests: { a: guest("a", "Annie"), b: guest("b", "Bob") } };
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", version: 3, document: theirs });
  await useKnotworkStore.getState().pullFromCloud();

  useKnotworkStore.getState().undo();
  expect(useKnotworkStore.getState().raw.guests).toEqual({ a: guest("a", "Ann"), b: guest("b", "Bob") });
  useKnotworkStore.getState().redo();
  expect(useKnotworkStore.getState().raw.guests).toEqual({ a: guest("a", "Annie"), b: guest("b", "Bob") });
});

test("undoing a seat leaves a partner's later guest at the same table", async () => {
  const guest = (id: string, assignedTableId: string | null) => ({ id, assignedTableId });
  const wedding = (g: string | null, h: string | null, seated: string[]) => ({
    ...(emptyKnotwork() as unknown as Record<string, unknown>),
    guests: { g: guest("g", g), h: guest("h", h) },
    seating: { tables: { t1: { id: "t1", capacity: 8, assignedGuestIds: seated } } },
  });
  const base = wedding(null, null, []);
  useKnotworkStore.setState({ raw: base, cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base) });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 2 });
  const mine = wedding("t1", null, ["g"]);
  useKnotworkStore.getState().setSlices([["guests", mine.guests], ["seating", mine.seating]]);
  await settle();
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", version: 3, document: wedding("t1", "t1", ["g", "h"]) });
  await useKnotworkStore.getState().pullFromCloud();

  useKnotworkStore.getState().undo();
  expect(useKnotworkStore.getState().raw.guests).toEqual(wedding(null, "t1", []).guests);
  expect((useKnotworkStore.getState().raw.seating as { tables: { t1: { assignedGuestIds: string[] } } }).tables.t1.assignedGuestIds).toEqual(["h"]);
});

test("undo after taking a partner's answer keeps their answer", async () => {
  const at = (venue: string, couple: string) => ({ ...(emptyKnotwork() as unknown as Record<string, unknown>), event: { coupleNames: couple, venue } });
  const base = at("A", "x");
  useKnotworkStore.setState({ raw: base, cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base) });
  pushDocumentMock.mockResolvedValue({ ok: false, reason: "conflict", version: 2, document: at("C", "x") });
  useKnotworkStore.getState().setSlice("event", at("B", "x").event);
  await settle();
  useKnotworkStore.getState().resolveConflicts(["event"], "theirs");
  useKnotworkStore.getState().undo();
  expect((useKnotworkStore.getState().raw.event as { venue: string }).venue).toBe("C");
});

test("undo after taking a partner's date still publishes that date", async () => {
  const on = (date: string) => {
    const empty = emptyKnotwork();
    const doc = { ...empty, event: { ...empty.event, coupleNames: "x", date } };
    return { ...doc, day: publishDay(doc, readTimeline(doc)) } as unknown as Record<string, unknown>;
  };
  const base = on("2027-01-01");
  useKnotworkStore.setState({ raw: base, cloudStatus: "idle", cloudVersion: 1, cloudAgreed: fingerprintParts(base) });
  pushDocumentMock.mockResolvedValue({ ok: false, reason: "conflict", version: 2, document: on("2027-03-03") });
  useKnotworkStore.getState().setSlices([["event", on("2027-02-02").event], ["day", on("2027-02-02").day]]);
  await settle();
  useKnotworkStore.getState().resolveConflicts(["event"], "theirs");
  useKnotworkStore.getState().undo();
  expect(checkCrossSlice(useKnotworkStore.getState().raw).errors).toEqual([]);
});

/** A conflict waiting, and the same thing as stored by the link: what each last agreed on. */
function pendingConflict() {
  const base = emptyKnotwork() as unknown as Record<string, unknown>;
  return {
    agreed: fingerprintParts(base),
    mine: { ...base, event: { coupleNames: "mine" } },
    theirs: { ...base, event: { coupleNames: "theirs" } },
  };
}

test("losing signal does not drop a waiting choice and push this device's side over the other", async () => {
  const { agreed, mine } = pendingConflict();
  useKnotworkStore.setState({ cloudStatus: "conflict", cloudVersion: 2, cloudAgreed: agreed, raw: mine });
  fetchCloudDocumentMock.mockResolvedValue({ ok: false, reason: "unreachable" });
  await useKnotworkStore.getState().pullFromCloud();
  await useKnotworkStore.getState().syncToCloud();
  expect(useKnotworkStore.getState().cloudStatus).toBe("conflict");
  expect(pushDocumentMock).not.toHaveBeenCalled();
});

test("back online after opening with no signal, both sides are compared before anything is sent", async () => {
  const { agreed, mine, theirs } = pendingConflict();
  linkMock.mockResolvedValue({ weddingId: "w1", version: 2, agreed });
  useKnotworkStore.setState({ raw: mine, weddingId: null });
  fetchWeddingsMock.mockResolvedValueOnce({ ok: false, reason: "unreachable" });
  await useKnotworkStore.getState().startCloudSync();

  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: theirs, version: 2 });
  await useKnotworkStore.getState().syncToCloud(); // the `online` event
  expect(pushDocumentMock).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().cloudStatus).toBe("conflict");
});

test("a first look that found no signal is tried again", async () => {
  useKnotworkStore.setState({ weddingId: null });
  fetchCloudDocumentMock.mockResolvedValueOnce({ ok: false, reason: "unreachable" });
  await useKnotworkStore.getState().startCloudSync();

  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: emptyKnotwork(), version: 4 });
  await useKnotworkStore.getState().pullFromCloud(); // the tab coming back
  expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
});

test("asking again while a first look is still out starts no second one", async () => {
  useKnotworkStore.setState({ weddingId: null, cloudUnstarted: true });
  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: emptyKnotwork(), version: 4 });
  await Promise.all([useKnotworkStore.getState().syncToCloud(), useKnotworkStore.getState().pullFromCloud()]);
  expect(fetchWeddingsMock).toHaveBeenCalledOnce();
});

test("a change waiting offline is still sent after a look that found no signal", async () => {
  useKnotworkStore.setState({ cloudStatus: "queued", cloudVersion: 2 });
  fetchCloudDocumentMock.mockResolvedValueOnce({ ok: false, reason: "unreachable" });
  await useKnotworkStore.getState().pullFromCloud();

  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", version: 2 });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 3, warnings: [] });
  await useKnotworkStore.getState().pullFromCloud();
  await settle();
  expect(pushDocumentMock).toHaveBeenCalledOnce();
});

test("a look that gets through after one that did not takes the warning down", async () => {
  useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 4 });
  fetchCloudDocumentMock.mockResolvedValueOnce({ ok: false, reason: "unreachable" });
  await useKnotworkStore.getState().pullFromCloud();
  expect(useKnotworkStore.getState().cloudStatus).toBe("error");

  fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", version: 4 });
  pushDocumentMock.mockResolvedValue({ ok: true, version: 5 });
  await useKnotworkStore.getState().pullFromCloud();
  await vi.waitFor(() => expect(useKnotworkStore.getState().cloudStatus).toBe("idle"));
});

test.each([
  ["the server is busy", { ok: false, reason: "unavailable", status: 429 }],
  ["the server fails", { ok: false, reason: "unavailable", status: 500 }],
  ["no answer comes", { ok: false, reason: "queued" }],
])("a save refused because %s is sent again without another edit", async (_, refused) => {
  vi.useFakeTimers();
  try {
    useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1 });
    pushDocumentMock.mockResolvedValueOnce(refused).mockResolvedValue({ ok: true, version: 2, warnings: [] });
    await useKnotworkStore.getState().syncToCloud();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushDocumentMock).toHaveBeenCalledTimes(2);
    expect(useKnotworkStore.getState().cloudStatus).toBe("idle");
  } finally {
    vi.useRealTimers();
  }
});

test.each([401, 413, 501])("a save refused with %s is not sent again on its own", async (status) => {
  vi.useFakeTimers();
  try {
    useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1 });
    pushDocumentMock.mockResolvedValue({ ok: false, reason: "unavailable", status });
    await useKnotworkStore.getState().syncToCloud();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(pushDocumentMock).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

test("a font or picture that did not upload is said, and sent again a minute later", async () => {
  vi.useFakeTimers();
  try {
    useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: 1 });
    syncAssetsMock.mockResolvedValueOnce({ uploaded: 0, downloaded: 0, unsent: 1 });
    fetchCloudDocumentMock.mockResolvedValue({ ok: true, weddingId: "w1", document: emptyKnotwork(), version: 2 });
    await useKnotworkStore.getState().pullFromCloud();
    await vi.advanceTimersByTimeAsync(0);
    expect(useKnotworkStore.getState().assetsUnsent).toBe(true);
    // The account cannot be looked at: nothing has arrived, so it is still said.
    syncAssetsMock.mockResolvedValueOnce({ uploaded: 0, downloaded: 0, unsent: null as unknown as number });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(useKnotworkStore.getState().assetsUnsent).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(useKnotworkStore.getState().assetsUnsent).toBe(false);
    expect(syncAssetsMock).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});
