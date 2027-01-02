"use client";

import type { Confirm } from "@/components/ui/Confirm";
import { EXAMPLE_MARK } from "@/lib/documents/mergeCloudDocument";
import { describe, hasContent, summarise } from "@/lib/model/content";
import { useCopies } from "@/lib/store/copies";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { countVisit } from "@/lib/usage/count";

/**
 * The example wedding, and the guard in front of it.
 *
 * Replacing somebody's real work with a demo is the worst thing this feature
 * could do, so a wedding with anything in it is never overwritten without
 * being told exactly what is about to go — and a copy of it is kept on this
 * device, to put back from Data.
 */


/** Nothing worth losing — by the same measure signing in uses. */
export function isWeddingEmpty(): boolean {
  return !hasContent(summarise(useKnotworkStore.getState().raw));
}

export async function loadExampleWedding(confirm: Confirm): Promise<"loaded" | "cancelled"> {
  const { raw, cloudStatus, status } = useKnotworkStore.getState();
  // Before the stored wedding is read, it looks empty: replacing it then would lose it with no copy.
  if (status === "idle" || status === "loading") throw new Error("Your wedding is still loading. Try again in a moment.");
  if (!isWeddingEmpty()) {
    // Synced, the example goes to the account too — and to whoever else is on
    // the wedding. The question has to say so.
    const shared = cloudStatus !== "disabled";
    const confirmed = await confirm({
      title: "Replace this wedding with the example?",
      body: `${describe(summarise(raw))} is replaced with the example${
        shared ? " — on your account too, so anyone else on the wedding sees the example instead" : ""
      }. A copy is kept on this device: put it back from Settings.`,
      action: "Replace it",
      tone: "danger",
    });
    if (!confirmed) return "cancelled";
  }
  // Kept even when it counts as empty: a supplier or a drawn room is not counted.
  if (Object.keys(raw).length > 0) await useCopies.getState().keep(raw, "Replaced by the example wedding.");
  const response = await fetch("/fixtures/example-wedding.knotwork.json");
  if (!response.ok) throw new Error("The example wedding could not be loaded.");
  const document = (await response.json()) as Record<string, unknown>;

  // `silent` keeps it out of the undo stack: the user did not make this change
  // by editing, and offering to undo it would offer to restore what they were
  // just warned they were replacing.
  //
  // Marked, so the front page can offer the way back out: someone looking
  // around must be able to start their own wedding without knowing to clear
  // the browser. Edits keep the mark (a write merges into the raw document),
  // but it only counts while the names are still the example's.
  useKnotworkStore.getState().replaceDocument({ ...document, [EXAMPLE_MARK]: true }, { silent: true });
  countVisit("example-opened", true);
  return "loaded";
}

/**
 * Leave the example for an empty wedding of your own.
 *
 * Undoable, and the example — with anything changed in it — is kept on this
 * device as well, so trying it out first never costs anything.
 */
export async function startYourOwnWedding(): Promise<void> {
  const { raw, replaceDocument } = useKnotworkStore.getState();
  await useCopies.getState().keep(raw, "The example wedding, kept when you started your own.");
  replaceDocument({}, { label: "starting your own wedding" });
}
