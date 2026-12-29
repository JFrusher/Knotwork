import type { RsvpStatus } from "@/lib/model/types";

export const REPLIES: Array<{ value: RsvpStatus; label: string }> = [
  { value: "confirmed", label: "Yes" },
  { value: "pending", label: "Not yet" },
  { value: "declined", label: "No" },
];

export const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";
