/** Adds one to today's total for a step. A beacon: nothing waits for it, and nothing is stored on the device. */
export function countVisit(step: string, example: boolean): void {
  navigator.sendBeacon("/api/visits", new Blob([JSON.stringify({ step, example })], { type: "application/json" }));
}
