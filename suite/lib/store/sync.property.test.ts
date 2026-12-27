/**
 * The sync torture test: two real stores, one account, and random orders of
 * edits, sends, answers, looks and dropped connections.
 *
 * Nothing about the merge or the store is modelled here. Each device is its own
 * copy of `useKnotworkStore`; only the network is faked, and it holds every
 * request until the run says it arrives and, separately, that its answer lands.
 *
 * A failure prints a seed. `SYNC_SEED=<seed> npm test -w suite -- sync.property`
 * replays it; `SYNC_RUNS=5000` searches for longer.
 */
import * as fc from "fast-check";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => void settle(undefined),
}));
vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("./openWedding", () => ({ OPEN_KEY: "knotwork.cloud.open", isAside: async () => false, readOpenChoice: async () => null }));
vi.mock("@/lib/documents/assets", () => ({ syncAssets: async () => ({ uploaded: 0, downloaded: 0 }) }));
vi.mock("@/lib/sentry/report", () => ({ reportError: () => {}, reportProblem: () => {} }));

type Raw = Record<string, unknown>;
type Guest = Record<string, string>;
type Store = (typeof import("./useKnotworkStore"))["useKnotworkStore"];

const RUNS = Number(process.env.SYNC_RUNS ?? 150);
const SEED = process.env.SYNC_SEED ? Number(process.env.SYNC_SEED) : undefined;

const copy = <T>(value: T): T => structuredClone(value);
const guestsOf = (raw: Raw) => (raw["guests"] ?? {}) as Record<string, Guest>;

/** The account: one document, one version, and a write refused unless it names that version. */
class Account {
  doc: Raw;
  version = 1;
  /** Requests sent and not yet arrived, then arrived and not yet answered. */
  sent: Array<() => () => void> = [];
  answering: Array<() => void> = [];

  constructor(start: Raw) {
    this.doc = copy(start);
  }

  request<T>(handle: () => T): Promise<T> {
    return new Promise((resolve) => {
      this.sent.push(() => {
        const answer = handle();
        return () => resolve(answer);
      });
    });
  }

  push(document: Raw, version: number) {
    const body = copy(document);
    return this.request(() => {
      if (version !== this.version) return { ok: false, reason: "conflict", version: this.version, document: copy(this.doc) };
      this.doc = body;
      return { ok: true, version: ++this.version };
    });
  }

  fetch(since?: number) {
    return this.request(() => ({
      ok: true,
      weddingId: "w1",
      version: this.version,
      ...(since === this.version ? {} : { document: copy(this.doc) }),
    }));
  }

  arrive(i: number) {
    if (this.sent.length) this.answering.push(this.sent.splice(i % this.sent.length, 1)[0]!());
  }

  answer(i: number) {
    if (this.answering.length) this.answering.splice(i % this.answering.length, 1)[0]!();
  }
}

interface Device {
  store: Store;
  online: boolean;
}

async function device(account: Account, start: Raw): Promise<Device> {
  const self = { online: true } as Device;
  vi.resetModules();
  vi.doMock("@/lib/documents/cloudSync", () => ({
    LINK_KEY: "knotwork.cloud.link",
    fetchWeddings: async () => ({ ok: true, weddings: [] }),
    fetchCloudDocument: async (_id: string, since?: number) => (self.online ? account.fetch(since) : { ok: false, reason: "unreachable" }),
    pushDocument: async (_id: string, document: Raw, version: number) =>
      self.online ? account.push(document, version) : { ok: false, reason: "queued" },
    readLink: async () => null,
    writeLink: async () => undefined,
  }));
  self.store = (await import("./useKnotworkStore")).useKnotworkStore;
  const { fingerprintParts } = await import("@/lib/documents/mergeCloudDocument");
  const { migrate } = await import("@jfrusher/knotwork");
  self.store.setState({
    status: "ready",
    raw: copy(start),
    doc: migrate(start),
    weddingId: "w1",
    cloudStatus: "idle",
    cloudVersion: account.version,
    cloudAgreed: fingerprintParts(start),
  });
  return self;
}

type Table = { id: string; assignedGuestIds: string[] };
const tablesOf = (raw: Raw) => ((raw["seating"] as { tables?: Record<string, Table> } | undefined)?.tables ?? {});

/** One change a person can make: a guest renamed, annotated, added, removed or moved to a table. */
type Edit = { kind: "name" | "note" | "add" | "remove" | "seat"; guest: number; value: number };

/** `mine` narrows a device to its own guests, so that two devices never touch the same one. */
function edit(d: Device, who: string, { kind, guest, value }: Edit, mine: boolean) {
  const raw = d.store.getState().raw;
  const guests = { ...guestsOf(raw) };
  const ids = Object.keys(guests).filter((id) => !mine || id.startsWith(who));
  if (kind === "add") {
    const id = `${who}-new${value}`;
    guests[id] = { id, name: `Guest ${value}` };
  } else {
    const id = ids[guest % ids.length];
    if (!id) return;
    if (kind === "seat") {
      const tableId = `t${value % 2}`;
      const tables = Object.fromEntries(
        Object.values(tablesOf(raw)).map((t) => {
          const others = t.assignedGuestIds.filter((other) => other !== id);
          return [t.id, { ...t, assignedGuestIds: t.id === tableId ? [...others, id] : others }];
        }),
      );
      guests[id] = { ...guests[id]!, assignedTableId: tableId };
      d.store.getState().replaceDocument({ ...raw, guests, seating: { ...(raw["seating"] as object), tables } });
      return;
    }
    if (kind === "remove") delete guests[id];
    else guests[id] = { ...guests[id]!, [kind === "name" ? "name" : "notes"]: `v${value}` };
  }
  d.store.getState().replaceDocument({ ...raw, guests });
}

type Step =
  | { do: "edit"; on: 0 | 1; edit: Edit }
  | { do: "tick" }
  | { do: "look"; on: 0 | 1 }
  | { do: "arrive" | "answer"; i: number }
  | { do: "line"; on: 0 | 1; online: boolean; noticed: boolean };

const side = fc.constantFrom<0 | 1>(0, 1);
const small = fc.nat({ max: 5 });
const stepsOf = (kinds: Edit["kind"][]) => fc.array(
  fc.oneof(
    { weight: 4, arbitrary: fc.record({ do: fc.constant("edit" as const), on: side, edit: fc.record({ kind: fc.constantFrom(...kinds), guest: small, value: small }) }) },
    { weight: 3, arbitrary: fc.record({ do: fc.constant("tick" as const) }) },
    { weight: 2, arbitrary: fc.record({ do: fc.constant("look" as const), on: side }) },
    { weight: 6, arbitrary: fc.record({ do: fc.constantFrom("arrive" as const, "answer" as const), i: small }) },
    { weight: 1, arbitrary: fc.record({ do: fc.constant("line" as const), on: side, online: fc.boolean(), noticed: fc.boolean() }) },
  ),
  { minLength: 1, maxLength: 40 },
);

const START: Raw = {
  seating: { tables: { t0: { id: "t0", assignedGuestIds: [] }, t1: { id: "t1", assignedGuestIds: [] } } },
  guests: Object.fromEntries(["a1", "a2", "b1", "b2"].map((id) => [id, { id, name: id }])),
};

const tick = () => vi.advanceTimersByTimeAsync(300);

/** Everyone back online and left alone until nothing is in the air; any question answered. */
async function quiesce(account: Account, devices: Device[], take: boolean[]) {
  for (const d of devices) d.online = true;
  let asked = 0;
  for (let round = 0; round < 30; round++) {
    for (let i = 0; i < 50 && (account.sent.length || account.answering.length); i++) {
      account.arrive(0);
      account.answer(0);
      await tick();
    }
    await tick();
    if (account.sent.length || account.answering.length) continue;
    const settled = devices.every((d) => d.store.getState().cloudStatus === "idle" && d.store.getState().cloudVersion === account.version);
    // A round in which both have looked, so neither is merely unaware.
    if (settled && round > 0) return;
    for (const d of devices) {
      const { cloudConflicts, resolveConflicts, pullFromCloud } = d.store.getState();
      if (cloudConflicts.length) resolveConflicts(cloudConflicts.map((c) => c.key), take[asked++ % take.length] ? "theirs" : "mine");
      else void pullFromCloud();
    }
    await tick();
  }
  throw new Error(`never settled: ${devices.map((d) => d.store.getState().cloudStatus).join(", ")}`);
}

async function run(script: Step[], mine: boolean, take: boolean[]) {
  const account = new Account(START);
  const devices = [await device(account, START), await device(account, START)];
  const who = ["a", "b"];
  /** What each device's own edits add up to, when no one else touches its guests. */
  const expected = copy(guestsOf(START));
  let conflicted = false;

  for (const step of script) {
    if (step.do === "edit") {
      const d = devices[step.on]!;
      const prefix = who[step.on]!;
      edit(d, prefix, step.edit, mine);
      if (mine) {
        for (const id of Object.keys(expected)) if (id.startsWith(prefix)) delete expected[id];
        for (const [id, guest] of Object.entries(guestsOf(d.store.getState().raw))) if (id.startsWith(prefix)) expected[id] = guest;
      }
    } else if (step.do === "tick") await tick();
    else if (step.do === "look") void devices[step.on]!.store.getState().pullFromCloud();
    else if (step.do === "line") {
      const d = devices[step.on]!;
      d.online = step.online;
      // What StoreHydrator does when the browser says it is back. A connection
      // that drops without the browser noticing never says so.
      if (step.online && step.noticed) void d.store.getState().syncToCloud();
    }
    else account[step.do](step.i);
    await vi.advanceTimersByTimeAsync(0);
    conflicted ||= devices.some((d) => d.store.getState().cloudConflicts.length > 0);
  }

  await quiesce(account, devices, take);
  return { account, devices, expected, conflicted };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/**
 * Seats are written on the guest and on the table; the two must still agree
 * after any merge. A guest with no seat field at all is left where the table has
 * them, which is `settleSeats`' own rule, so only a recorded seat is held to it.
 */
function expectSeatsToAgree(raw: Raw) {
  const guests = guestsOf(raw);
  const listed = Object.values(tablesOf(raw)).flatMap((t) => t.assignedGuestIds.map((id) => ({ id, table: t.id })));
  expect(new Set(listed.map((seat) => seat.id)).size).toBe(listed.length);
  for (const { id, table } of listed) expect(guests[id], `${id} is at ${table}`).toSatisfy((g?: Guest) => !!g && (g["assignedTableId"] ?? table) === table);
  for (const g of Object.values(guests)) if (g["assignedTableId"]) expect(listed).toContainEqual({ id: g["id"], table: g["assignedTableId"] });
}

test("two people editing their own guests are never asked to choose, and lose nothing", async () => {
  await fc.assert(
    fc.asyncProperty(stepsOf(["name", "note", "add", "remove"]), async (script) => {
      vi.clearAllTimers();
      const { account, devices, expected, conflicted } = await run(script, true, [false]);
      expect(guestsOf(account.doc)).toEqual(expected);
      for (const d of devices) expect(guestsOf(d.store.getState().raw)).toEqual(expected);
      expect(conflicted).toBe(false);
    }),
    { numRuns: RUNS, seed: SEED },
  );
}, 300_000);

test("two people editing anything end up with the same wedding as the account", async () => {
  await fc.assert(
    fc.asyncProperty(stepsOf(["name", "note", "add", "remove", "seat"]), fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }), async (script, take) => {
      vi.clearAllTimers();
      const { account, devices } = await run(script, false, take);
      for (const d of devices) {
        expect(guestsOf(d.store.getState().raw)).toEqual(guestsOf(account.doc));
        expect(tablesOf(d.store.getState().raw)).toEqual(tablesOf(account.doc));
      }
      expectSeatsToAgree(account.doc);
    }),
    { numRuns: RUNS, seed: SEED },
  );
}, 300_000);
