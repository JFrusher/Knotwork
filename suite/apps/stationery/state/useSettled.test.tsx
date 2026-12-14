// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSettled } from "./useSettled";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("holds the old value until the new one has stopped changing", () => {
  const { result, rerender } = renderHook(({ v }) => useSettled(v, 200), { initialProps: { v: 1 } });
  rerender({ v: 2 });
  act(() => void vi.advanceTimersByTime(150));
  rerender({ v: 3 });
  act(() => void vi.advanceTimersByTime(150));
  expect(result.current).toBe(1);
  act(() => void vi.advanceTimersByTime(60));
  expect(result.current).toBe(3);
});
