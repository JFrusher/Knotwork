import { createStore, promisifyRequest, type UseStore } from "idb-keyval";

let opened: UseStore | undefined;
/** idb-keyval's own store by name: reading through it at the start has it open before the first save. */
export const device: UseStore = (mode, work) => (opened ??= createStore("keyval-store", "keyval"))(mode, work);

// A page on its way out is gone before it can hear back what was stored.
let closing = false;
if (typeof window !== "undefined")
  for (const event of ["beforeunload", "pagehide"])
    window.addEventListener(event, () => {
      closing = true;
      // Still here after all: "leave site?" was answered no, or the page came back.
      setTimeout(() => (closing = false));
    }, true);

/**
 * Store `mine`, then in the same step let `settle` see what was there, and what
 * is under the `besides` keys, and say what to keep. `mine` is queued before the
 * answer comes back, so a page reloaded a moment later still kept it;
 * idb-keyval's `update` queues nothing until then, and lost half of those edits.
 */
export async function saveSettled(key: string, mine: unknown, besides: string[], settle: (stored: unknown, ...besides: unknown[]) => unknown): Promise<void> {
  await device("readwrite", (store) => {
    if (!closing) {
      const others = besides.map((other) => store.get(other));
      const read = store.get(key);
      // Answered in the order asked, so the others are in.
      read.onsuccess = () => {
        const kept = settle(read.result, ...others.map((other) => other.result));
        if (kept !== mine) store.put(kept, key);
      };
    }
    store.put(mine, key);
    return promisifyRequest(store.transaction);
  });
}
