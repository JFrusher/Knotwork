// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

let path = "/guests";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("@/lib/tour/useTour", () => ({ useTour: () => ({ start: vi.fn() }) }));
vi.mock("@/components/ui/Confirm", () => ({ useConfirm: () => vi.fn() }));

const { ExampleOffer } = await import("./ExampleOffer");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");

const offered = (on: string, state: Partial<ReturnType<typeof useKnotworkStore.getState>> = {}) => {
  path = on;
  useKnotworkStore.setState({ status: "ready", raw: {}, weddingId: null, ...state });
  render(<ExampleOffer />);
  return screen.queryByRole("button", { name: "Explore the example wedding" }) !== null;
};

afterEach(cleanup);

test.each(["/guests", "/seating", "/stationery", "/timeline", "/delegation", "/settings"])(
  "an empty wedding is offered the example on %s",
  (on) => expect(offered(on)).toBe(true),
);

test.each(["/", "/setup", "/login", "/invite/abc", "/welcome", "/weddings"])("no offer on %s", (on) =>
  expect(offered(on)).toBe(false),
);

test("no offer once there is something in the wedding, on an account, or before it has loaded", () => {
  expect(offered("/guests", { raw: { event: { coupleNames: "Alex & Sam" } } })).toBe(false);
  cleanup();
  expect(offered("/guests", { weddingId: "w1" })).toBe(false);
  cleanup();
  expect(offered("/guests", { status: "loading" })).toBe(false);
});
