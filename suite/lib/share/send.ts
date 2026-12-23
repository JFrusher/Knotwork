"use client";

import { useSyncExternalStore } from "react";
import { reportError } from "@/lib/sentry/report";

const never = () => () => {};

/** Whether this device has a share sheet: nearly every phone, fewer laptops. Where it has none, Copy is the way. */
export function useCanSend(): boolean {
  return useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
}

/** The device's own share sheet, with a link or a message in it. */
export async function send(data: { url: string } | { text: string }): Promise<void> {
  try {
    await navigator.share(data);
  } catch (cause) {
    // Closing the sheet is a choice, not a fault.
    if (cause instanceof DOMException && cause.name === "AbortError") return;
    reportError(cause, "sharing a link");
    throw new Error("It could not be sent from here. Copy it instead.");
  }
}
