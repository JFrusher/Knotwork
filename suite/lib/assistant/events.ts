import type { HarnessEvent } from "./harness";

/** Her answer as it arrives: one JSON event a line. */
export async function eachEvent(response: Response, told: (event: HarnessEvent) => void): Promise<void> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    pending += value;
    const lines = pending.split("\n");
    pending = lines.pop()!;
    for (const line of lines.filter(Boolean)) told(JSON.parse(line) as HarnessEvent);
  }
}
