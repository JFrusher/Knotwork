import { del, get, keys } from "idb-keyval";
import { ARRIVED_PREFIX, LAID_PREFIX, TAKEN_PREFIX } from "@/lib/binder/binder";
import { CHANGED_PREFIX } from "@/lib/changed/notes";
import { forgetAllow } from "@/lib/assistant/useAllow";
import { setOwnKey } from "@/lib/assistant/useOwnKey";
import { fingerprintParts, type Agreed } from "@/lib/documents/mergeCloudDocument";
import { allAssetsSent } from "@/lib/documents/assets";
import { hasContent, summarise } from "@/lib/model/content";
import { COPIES_KEY } from "./copies";
import { forgetEverySpare, landedKey, readSpares } from "./spare";
import { useKnotworkStore } from "./useKnotworkStore";

/**
 * Printer calibration belongs to the printer beside this device, not to any
 * wedding — it stays when a wedding goes.
 */
const DEVICE_KEYS = new Set(["plaque.printers", "plaque.printer.active"]);

/** Whether there is work in `document` that the account, as last agreed, does not have. */
function unsent(document: unknown, agreed: Agreed): boolean {
  // With an agreement, any part that moved counts; without one, only a wedding with something in it.
  if (Object.keys(agreed).length === 0 && !hasContent(summarise(document))) return false;
  const here = fingerprintParts(document as Record<string, unknown>);
  const keysOf = new Set([...Object.keys(here), ...Object.keys(agreed)]);
  // "absent" is how a part removed on the account is agreed.
  return [...keysOf].some((key) => (here[key] ?? "absent") !== (agreed[key] ?? "absent"));
}

/**
 * What removing would destroy for good: changes to the open wedding, or to one
 * put aside, fonts and pictures, that never reached the account (sending the open
 * ones first), and the copies kept only here.
 */
export async function unsavedOnDevice(): Promise<{ here: boolean; elsewhere: boolean; files: boolean; copies: boolean }> {
  const openUnsent = () => {
    const { status, raw, weddingId, cloudAgreed } = useKnotworkStore.getState();
    // A wedding that cannot be read cannot be shown to be saved.
    if (status !== "ready") return true;
    return unsent(raw, weddingId === null ? {} : cloudAgreed);
  };
  if (openUnsent()) await useKnotworkStore.getState().syncToCloud();

  let elsewhere = false;
  for (const key of await keys()) {
    if (!String(key).startsWith("knotwork.wedding.")) continue;
    const aside = (await get(key)) as { document: unknown; link: { agreed: Agreed } };
    elsewhere ||= unsent(aside.document, aside.link.agreed);
  }
  // The last change to one put aside, which its page was closed before it could store.
  const { weddingId } = useKnotworkStore.getState();
  for (const [key, spare] of await readSpares()) elsewhere ||= spare.weddingId !== weddingId && !(await get(landedKey(key)));
  const files = !(await allAssetsSent(weddingId));
  const copies = ((await get(COPIES_KEY)) as unknown[] | undefined)?.length;
  return { here: openUnsent(), elsewhere, files, copies: Boolean(copies) };
}

/**
 * Everything the wedding left on this device: the document, its link to the
 * account, kept copies, fonts and artwork, and which of its photos the Binder
 * has ticked off, and the person's choices and own AI key for Charis. For signing out of a
 * computer that is not yours. That this device has seen the tour is the
 * device's, and stays.
 */
export async function removeWeddingFromDevice(): Promise<void> {
  // The page saves once more as it is left, which would put the wedding back.
  useKnotworkStore.setState({ away: "leaving" });
  try {
    // First: where this fails, the page says that nothing was removed.
    await forgetEverySpare();
    for (const key of await keys()) {
      if (!DEVICE_KEYS.has(String(key))) await del(key);
    }
  } catch (cause) {
    useKnotworkStore.setState({ away: false });
    throw cause;
  }
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(TAKEN_PREFIX) || key.startsWith(ARRIVED_PREFIX) || key.startsWith(LAID_PREFIX) || key.startsWith(CHANGED_PREFIX)) localStorage.removeItem(key);
  }
  forgetAllow();
  setOwnKey(null);
}
