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
  useKnotworkStore.setState({ status: "ready", cloudStatus: "idle", weddingId: "w1", doc, raw: doc as unknown as Record<string, unknown> });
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

  // An old copy, while the account is out of reach, may lack a supplier or helper a partner has added.
  cleanup();
  keepCurrent.mockClear();
  useKnotworkStore.setState({ cloudStatus: "error" });
  render(<Keeper />);
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(keepCurrent).not.toHaveBeenCalled();
});
