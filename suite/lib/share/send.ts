"use client";

import { useSyncExternalStore } from "react";
import { reportError } from "@/lib/sentry/report";

const never = () => () => {};

/** Whether this device has a share sheet: nearly every phone, fewer laptops. Where it has none, Copy is the way. */
export function useCanSend(): boolean {
  return useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
}

/** The device's own share sheet, with a link or a message in it. */
export function send(data: { url: string } | { text: string }): void {
  navigator.share(data).catch((cause: unknown) => {
    // Closing the sheet is a choice, not a fault.
    if (!(cause instanceof DOMException && cause.name === "AbortError")) reportError(cause, "sharing a link");
  });
}
