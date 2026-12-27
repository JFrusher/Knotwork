import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useVoice } from "./useVoice";

afterEach(() => vi.unstubAllGlobals());

test("cancel closes the mic and sends nothing it had heard", async () => {
  let rec!: { onresult: (e: unknown) => void; onend: () => void };
  vi.stubGlobal(
    "SpeechRecognition",
    class {
      constructor() {
        rec = this as never;
      }
      start() {}
      stop() {
        rec.onend();
      }
      abort() {
        rec.onend();
      }
    },
  );
  const sent = vi.fn();
  const { result } = renderHook(() => useVoice(sent));
  await act(() => result.current.start());
  act(() => rec.onresult({ results: [[{ transcript: "where is box three" }]] }));
  act(() => result.current.cancel());
  expect(result.current.listening).toBe(false);
  expect(sent).not.toHaveBeenCalled();
});
