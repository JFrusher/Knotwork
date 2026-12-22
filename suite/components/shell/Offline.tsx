"use client";

import { useSyncExternalStore } from "react";

const listen = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

/** Says the signal has gone, so that nobody takes a saved-here edit for a shared one. */
export function Offline() {
  const online = useSyncExternalStore(listen, () => navigator.onLine, () => true);
  return online ? null : (
    // Laid over the page, because the tools are sized from the header's height.
    <p role="status" className="absolute inset-x-0 top-full border-b border-charcoal/10 bg-parchment px-4 py-1 text-center text-sm text-charcoal">
      No signal. Changes are saved on this device.
    </p>
  );
}
