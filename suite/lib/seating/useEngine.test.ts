import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { SolveInput } from "@jfrusher/knotwork/seating";
import { useEngine } from "./useEngine";
import { useNewSeating } from "./useNewSeating";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a plan it has since forgotten is asked for again, not waited on for ever", () => {
  const posted: string[] = [];
  let answer = (_: unknown) => {};
  vi.stubGlobal(
    "Worker",
    class {
      set onmessage(handler: (event: unknown) => void) {
        answer = handler;
      }
      postMessage({ key }: { key: string }) {
        posted.push(key);
      }
      terminate() {}
    },
  );
  useNewSeating.setState({ on: true });
  const ask = (seed: number) => ({ seed }) as unknown as SolveInput;
  const { result, rerender } = renderHook(({ seed }) => {
    const { engine, working } = useEngine();
    return { plan: engine!(ask(seed)), working: working() };
  }, { initialProps: { seed: 0 } });

  const reply = () => act(() => answer({ data: { key: posted.at(-1), result: {} } }));
  reply();
  // More plans than are kept, so the first is forgotten.
  for (let seed = 1; seed <= 20; seed++) {
    rerender({ seed });
    reply();
  }
  const before = posted.length;
  rerender({ seed: 0 });
  expect(posted).toHaveLength(before + 1);
  reply();
  expect(result.current.working).toBe(false);
});
