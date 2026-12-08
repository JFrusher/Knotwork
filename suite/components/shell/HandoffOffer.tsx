"use client";

import { useEffect } from "react";
import { useConfirm } from "@/components/ui/Confirm";
import { planHandoff, readHandoff } from "@/lib/calculators/handoff";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** Offers what a public calculator sent over in the address, once the wedding has loaded; writes nothing unasked. */
export function HandoffOffer() {
  const status = useKnotworkStore((state) => state.status);
  const confirm = useConfirm();

  useEffect(() => {
    if (status !== "ready") return;
    const handoff = readHandoff(window.location.hash);
    if (!handoff) return;
    window.history.replaceState(null, "", window.location.pathname);
    const plan = planHandoff(handoff, useKnotworkStore.getState().doc);
    // Null only when every moment is already on the Timeline: nothing to offer.
    if (!plan) return;
    void (async () => {
      if (!(await confirm({ title: plan.title, body: <p>{plan.body}</p>, action: "Keep it" }))) return;
      const state = useKnotworkStore.getState();
      state.setSlices(plan.slices(state.raw), { label: plan.label });
    })();
  }, [status, confirm]);

  return null;
}
