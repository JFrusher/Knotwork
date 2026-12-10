import { renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useFollow } from "./useFollow";

// A box 500 high with a size the test sets, scrolled as a browser would: never past the end.
function box(height: number) {
  const element = document.createElement("div");
  const size = { scrollHeight: height, scrollTop: 0 };
  Object.defineProperty(element, "clientHeight", { get: () => 500 });
  Object.defineProperty(element, "scrollHeight", { get: () => size.scrollHeight });
  Object.defineProperty(element, "scrollTop", { get: () => size.scrollTop, set: (value: number) => { size.scrollTop = Math.max(0, Math.min(value, size.scrollHeight - 500)); } });
  return { element, size };
}

let resized = () => {};
vi.stubGlobal(
  "ResizeObserver",
  class {
    constructor(callback: () => void) {
      resized = callback;
    }
    observe() {}
    disconnect() {}
  },
);
afterEach(() => (resized = () => {}));

test("follows the end, lets them read back, and follows again when they ask", () => {
  const { element, size } = box(1000);
  const content = { current: document.createElement("div") };
  const scroller = { current: element };
  const { rerender } = renderHook(({ asked }) => useFollow(scroller, content, true, asked), { initialProps: { asked: 1 } });
  // Opened: at the end at once.
  expect(size.scrollTop).toBe(500);

  // Her words arrive: still at the end.
  size.scrollHeight = 1200;
  resized();
  expect(size.scrollTop).toBe(700);

  // More words land before the scroll event of the last move: that is not them scrolling up.
  size.scrollHeight = 1400;
  element.dispatchEvent(new Event("scroll"));
  resized();
  expect(size.scrollTop).toBe(900);

  // They scroll up to read: more words do not pull them down.
  size.scrollTop = 300;
  element.dispatchEvent(new Event("scroll"));
  size.scrollHeight = 1600;
  resized();
  expect(size.scrollTop).toBe(300);

  // Their next question brings them back to the end.
  rerender({ asked: 2 });
  size.scrollHeight = 1700;
  resized();
  expect(size.scrollTop).toBe(1200);
});
