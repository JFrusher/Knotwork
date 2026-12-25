import { z } from "zod";

/**
 * What an enquiry already says about the couple, carried to the welcome that asks
 * for it. In session storage, not the address: names do not go into page counts.
 */
const KEY = "knotwork.enquiry";
const handover = z.object({ partners: z.tuple([z.string(), z.string()]), date: z.string() });

/** "Sam and Alex", "Sam & Alex" or "Sam + Alex" as the two names. */
export function partnersIn(name: string): [string, string] {
  const [a = "", ...rest] = name.trim().split(/\s*(?:&|\+|\band\b)\s*/i);
  return [a, rest.join(" and ")];
}

export function handOver(name: string, date: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ partners: partnersIn(name), date }));
}

export function handedOver(): z.infer<typeof handover> | null {
  const kept = sessionStorage.getItem(KEY);
  return kept ? handover.parse(JSON.parse(kept)) : null;
}

export function clearHandover() {
  sessionStorage.removeItem(KEY);
}
