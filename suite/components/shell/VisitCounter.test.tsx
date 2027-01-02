import { render } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

let pathname = "/";
const beacon = vi.fn((_url: string, _body: Blob) => true);
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const { VisitCounter } = await import("./VisitCounter");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");

beforeEach(() => {
  navigator.sendBeacon = beacon as unknown as Navigator["sendBeacon"];
  beacon.mockClear();
});

const sent = () => Promise.all(beacon.mock.calls.map(async ([url, body]) => [url, JSON.parse(await body.text())]));

test("counts each listed page once a load, and only once the wedding is read", async () => {
  useKnotworkStore.setState({ status: "loading", raw: {} });
  const view = render(<VisitCounter />);
  expect(beacon).not.toHaveBeenCalled();
  useKnotworkStore.setState({ status: "ready" });
  view.rerender(<VisitCounter />);
  for (const path of ["/seating", "/money/bill/secret", "/"]) {
    pathname = path;
    view.rerender(<VisitCounter />);
  }
  expect(await sent()).toEqual([
    ["/api/visits", { step: "/", example: false }],
    ["/api/visits", { step: "/seating", example: false }],
  ]);
});

test("the example arriving on a page already counted does not count that page again", async () => {
  pathname = "/guests";
  useKnotworkStore.setState({ status: "ready", raw: {} });
  const view = render(<VisitCounter />);
  useKnotworkStore.setState({ raw: { exampleWedding: true } });
  view.rerender(<VisitCounter />);
  pathname = "/timeline";
  view.rerender(<VisitCounter />);
  expect(await sent()).toEqual([
    ["/api/visits", { step: "/guests", example: false }],
    ["/api/visits", { step: "/timeline", example: true }],
  ]);
});
