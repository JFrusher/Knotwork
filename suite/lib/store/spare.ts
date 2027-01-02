import type { CloudLink } from "@/lib/documents/cloudSync";

/**
 * A spare of the last change, until the wedding itself is stored.
 *
 * Storing the wedding first reads what other tabs stored, so on a slow device a
 * page that goes away meanwhile takes the change with it. This is committed as
 * it is asked, in a database of its own, so it waits for nothing. The next start
 * finds it and puts the change in.
 */
export interface Spare {
  /** The wedding as changed here, and as stored before that: the difference is the change. */
  document: Record<string, unknown>;
  base: Record<string, unknown>;
  /** What earlier saves here were storing just then: any of them may have landed without a word. */
  underWay: Array<Record<string, unknown>>;
  /** Null for one no account holds. */
  weddingId: string | null;
  /** What `document` was last agreed with the account at, whose changes it may hold too. */
  link: CloudLink | null;
  /** When it was kept: of two that changed one thing, the later is the choice. */
  at: number;
}

const STORE = "spare";
let opened: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  return (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("knotwork-spares", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      // A phone may close it behind the app's back: the next use opens it again.
      request.result.onclose = () => (opened = undefined);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((cause: unknown) => {
    opened = undefined;
    throw cause;
  }));
}
// Open before the first change: opening is what a closing page has no time for.
if (typeof indexedDB !== "undefined") open().catch(() => {});

async function ask<T>(mode: IDBTransactionMode, none: T, work: (store: IDBObjectStore) => () => T): Promise<T> {
  // Tests and the server have no database; every browser the app supports does.
  if (typeof indexedDB === "undefined") return none;
  let db = await open();
  let transaction: IDBTransaction;
  try {
    transaction = db.transaction(STORE, mode);
  } catch {
    // Closed without a word: opened again, and only that one's failure is a failure.
    opened = undefined;
    db = await open();
    transaction = db.transaction(STORE, mode);
  }
  return new Promise((resolve, reject) => {
    const answer = work(transaction.objectStore(STORE));
    // A write must not wait on a closing page. A read committed early was heard as done with a result still missing.
    if (mode === "readwrite") transaction.commit();
    transaction.oncomplete = () => {
      // Thrown from here it would be nobody's to catch, and the wedding would wait to open for ever.
      try {
        resolve(answer());
      } catch (cause) {
        reject(cause);
      }
    };
    // The browser stops one without always saying why.
    transaction.onabort = () => reject(transaction.error ?? new Error("the browser stopped the read or write"));
  });
}

const write = (work: (store: IDBObjectStore) => void) =>
  ask("readwrite", undefined, (store) => {
    work(store);
    return () => undefined;
  });

/** The spares this page answers for, taken in or its own: the next it keeps has all that is in them. */
let held: string[] = [];

/** Every spare on this device, by key: of any wedding, from any page. */
export const readSpares = () =>
  ask<Array<[string, Spare]>>("readonly", [], (store) => {
    const keys = store.getAllKeys();
    const spares = store.getAll();
    return () => keys.result.map((key, at) => [String(key), spares.result[at] as Spare]);
  });

/** `covers` are the spares with nothing in them that this one, or the save it is for, has not. */
export function keepSpare(spare: Spare): { covers: string[]; kept: Promise<void> } {
  // Not `crypto.randomUUID`, which a page over plain http has not got.
  const key = `${spare.at}-${Math.random()}`;
  const older = held;
  held = [key];
  return {
    covers: [key, ...older],
    kept: write((store) => {
      store.put(spare, key);
      for (const each of older) store.delete(each);
    }).catch((cause: unknown) => {
      held.push(...older);
      throw cause;
    }),
  };
}

/** Stored with a save, in one step: the spare of that name is not needed. */
export const landedKey = (spare: string) => `knotwork.landed.${spare}`;

/** This page has the change in that spare now. */
export const takeSpare = (key: string) => void held.push(key);

export const heldSpares = (): readonly string[] => held;

export const dropSpares = (keys: readonly string[]) => write((store) => keys.forEach((key) => store.delete(key)));

/** For a wedding that was left. */
export async function forgetSpares(weddingId: string | null): Promise<void> {
  await dropSpares((await readSpares()).flatMap(([key, spare]) => (spare.weddingId === weddingId ? [key] : [])));
}

export const forgetEverySpare = () => write((store) => store.clear());
