// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { GuestLinkKeeper } from "./GuestLinkKeeper";
import { HelperLinkKeeper } from "./HelperLinkKeeper";
import { SupplierLinkKeeper } from "./SupplierLinkKeeper";
import { useHelperLinks } from "@/lib/helpers/links";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { useGuestLink } from "@/lib/share/guestLink";
import { RsvpLinkKeeper } from "./RsvpLinkKeeper";
import { SiteLinkKeeper } from "./SiteLinkKeeper";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const asked = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  // No link yet: this device opened before anything was published.
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    asked(url);
    return Response.json(url.startsWith("/api/share") ? { link: null } : { links: [], answers: [] });
  }));
  const doc = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", cloudStatus: "idle", cloudUnstarted: false, weddingId: "w1", doc, raw: doc as unknown as Record<string, unknown> });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test.each([
  ["seat", GuestLinkKeeper, "/api/share?wedding=w1"],
  ["reply", RsvpLinkKeeper, "/api/rsvp?wedding=w1"],
  ["helper", HelperLinkKeeper, "/api/helpers?wedding=w1"],
  ["supplier", SupplierLinkKeeper, "/api/suppliers?wedding=w1"],
])("a device open since before the first %s link was published looks for it after an edit", async (_, Keeper, url) => {
  render(<Keeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  asked.mockClear();
  act(() => useKnotworkStore.setState({ doc: { ...useKnotworkStore.getState().doc } }));
  await act(() => vi.advanceTimersByTimeAsync(3500));
  expect(asked).toHaveBeenCalledWith(url);
});

test("a look that finds no seat link does not hide one published while it was looking", async () => {
  let answer!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
  useGuestLink.setState({ weddingId: "w1", link: null });
  const looking = useGuestLink.getState().keepCurrent();
  const published = { token: "t", key: "k", showPlan: false, fingerprint: "f", publishedAt: "2026-01-01" };
  useGuestLink.setState({ link: published });
  answer(Response.json({ link: null }));
  await looking;
  expect(useGuestLink.getState().link).toEqual(published);
});

test("a look that finds no supplier link does not hide one published while it was looking", async () => {
  let answer!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));
  useSupplierLinks.setState({ weddingId: "w1", links: [] });
  const looking = useSupplierLinks.getState().keepCurrent();
  await vi.advanceTimersByTimeAsync(0);
  const published = { teamId: "a", token: "t", key: "k", fingerprint: "f" } as never;
  useSupplierLinks.setState({ links: [published] });
  answer(Response.json({ links: [] }));
  await looking;
  expect(useSupplierLinks.getState().links).toEqual([published]);
});

test.each([
  ["supplier", SupplierLinkKeeper, useSupplierLinks],
  ["helper", HelperLinkKeeper, useHelperLinks],
])("opening the app brings the %s links up to date without waiting for an edit", async (_, Keeper, links) => {
  const keepCurrent = vi.spyOn(links.getState(), "keepCurrent");
  render(<Keeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(keepCurrent).toHaveBeenCalledTimes(1);
});

test.each([
  ["supplier", SupplierLinkKeeper, { teamId: "added-by-partner" }],
  ["helper", HelperLinkKeeper, { personId: "added-by-partner" }],
])("an old copy never takes down a %s link a partner has added, even while the account is asked again", async (_, Keeper, whose) => {
  const methods: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    methods.push(init?.method ?? "GET");
    return Response.json({ links: [{ ...whose, token: "t", key: "k", fingerprint: "f", publishedAt: "2026-01-01", confirmedAt: null }], ticks: {} });
  }));
  // Out of reach at the start, and now being asked again.
  useKnotworkStore.setState({ cloudUnstarted: true, cloudStatus: "syncing" });
  render(<Keeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(methods).not.toContain("DELETE");

  // The account has answered and they are really not on it: now the link goes.
  act(() => useKnotworkStore.setState({ cloudUnstarted: false, cloudStatus: "idle" }));
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(methods).toContain("DELETE");
});

test("a first read of the seat link that fails is said as it is, and tried again after an edit", async () => {
  useGuestLink.setState({ weddingId: null, link: undefined, problem: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    asked(url);
    throw new TypeError("Load failed");
  }));
  render(<GuestLinkKeeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(useGuestLink.getState().problem).toBe("Load failed");
  asked.mockClear();
  act(() => useKnotworkStore.setState({ doc: { ...useKnotworkStore.getState().doc } }));
  await act(() => vi.advanceTimersByTimeAsync(3500));
  expect(asked).toHaveBeenCalledWith("/api/share?wedding=w1");
});

test("a failed first read of the seat link, then one that finds none, ends at no link rather than still checking", async () => {
  useGuestLink.setState({ weddingId: null, link: undefined, problem: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new TypeError("Load failed")).mockImplementation(async () => Response.json({ link: null })));
  render(<GuestLinkKeeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(useGuestLink.getState().link).toBeNull();
});

test.each([
  ["seat", GuestLinkKeeper, { link: null }],
  ["website", SiteLinkKeeper, { link: { token: "t", key: "k", fingerprint: "f", photoId: null, publishedAt: "2026-01-01" } }],
  ["reply", RsvpLinkKeeper, { links: [], answers: [] }],
  ["helper", HelperLinkKeeper, { links: [], ticks: {} }],
  ["supplier", SupplierLinkKeeper, { links: [] }],
])("a %s link that could not be brought up to date is tried again without another edit", async (_, Keeper, found) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Read once on opening, then the read before republishing fails.
  const fetched = vi.fn(async (_url: string) => Response.json(found));
  fetched.mockImplementationOnce(async () => Response.json(found)).mockImplementationOnce(async () => {
    throw new TypeError("Load failed");
  });
  vi.stubGlobal("fetch", fetched);
  render(<Keeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(fetched).toHaveBeenCalledTimes(2);
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(fetched.mock.calls.length).toBeGreaterThan(2);
});

test("a first read of the supplier links that fails is tried again after an edit", async () => {
  useSupplierLinks.setState({ weddingId: null, links: undefined, problem: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    asked(url);
    throw new TypeError("Load failed");
  }));
  render(<SupplierLinkKeeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  asked.mockClear();
  act(() => useKnotworkStore.setState({ doc: { ...useKnotworkStore.getState().doc } }));
  await act(() => vi.advanceTimersByTimeAsync(3500));
  expect(asked).toHaveBeenCalledWith("/api/suppliers?wedding=w1");
});

test("a first read of the supplier links that fails, then one that finds none, ends at none rather than still checking", async () => {
  useSupplierLinks.setState({ weddingId: null, links: undefined, problem: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new TypeError("Load failed")).mockImplementation(async () => Response.json({ links: [] })));
  render(<SupplierLinkKeeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(useSupplierLinks.getState().links).toEqual([]);
});

test("a link that keeps failing is left until the next edit after five more tries", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetched = vi.fn(async (): Promise<Response> => {
    throw new TypeError("Load failed");
  });
  vi.stubGlobal("fetch", fetched);
  render(<GuestLinkKeeper />);
  await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
  // The read on opening, the first try, and five more.
  expect(fetched).toHaveBeenCalledTimes(7);
});
