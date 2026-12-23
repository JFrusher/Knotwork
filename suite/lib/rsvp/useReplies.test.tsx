import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import type { Guest } from "@/lib/model/types";

const matching = vi.hoisted(() => vi.fn());
vi.mock("./apply", () => ({ guestsByKey: matching }));
const { useReplies } = await import("./useReplies");
const { useRsvpLinks } = await import("./links");
const { rsvpForm } = await import("./form");
const { readRsvp } = await import("./settings");
const { fingerprint } = await import("@/lib/documents/fingerprint");

afterEach(cleanup);

const wedding = (guests: Record<string, unknown>, rsvp: Record<string, unknown> = {}) => migrate({ ...emptyKnotwork(), guests, rsvp: { secret: "s".repeat(43), ...rsvp } });
const ann = { id: "a", firstName: "Ann", rsvpStatus: "pending", familyId: "f1" };

test("after the guest list changes, nothing is offered until answers are matched again", async () => {
  matching.mockResolvedValue(new Map());
  const { result, rerender } = renderHook(({ doc }) => useReplies(doc), { initialProps: { doc: wedding({ a: ann }) } });
  await waitFor(() => expect(result.current.wait).toBeNull());

  let finish!: (map: Map<string, Guest>) => void;
  matching.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  rerender({ doc: wedding({ a: ann, b: { id: "b", firstName: "Bea", rsvpStatus: "pending" } }) });
  expect(result.current.wait).toBe("Checking who has replied…");
  await act(async () => finish(new Map()));
  expect(result.current.wait).toBeNull();
});

const settings = { name: "", mode: "named", scope: { kind: "all" }, closesAt: null as string | null, acceptsLate: false };
/** A link as published from this wedding, under these settings. */
const published = async (doc: ReturnType<typeof wedding>, linkId: string, over: Partial<typeof settings> = {}) => ({
  linkId, token: linkId, key: "k", closesAt: null, acceptsLate: false, publishedAt: "", ...over,
  fingerprint: fingerprint(await rsvpForm(doc, readRsvp(doc).links[linkId]!)),
});
const linkFor = async (doc: ReturnType<typeof wedding>, members: unknown[]) => {
  const { result } = renderHook(() => useReplies(doc));
  await waitFor(() => expect(result.current.wait).toBeNull());
  return result.current.replyLink(members as Guest[]);
};

test("a published link that has closed is passed over for one that can still be answered", async () => {
  matching.mockResolvedValue(new Map());
  const doc = wedding({ a: ann }, { links: { old: settings, live: settings } });
  useRsvpLinks.setState({ links: [await published(doc, "old", { closesAt: "2000-01-01T00:00:00Z" }), await published(doc, "live")], answers: [] });
  expect(await linkFor(doc, [ann])).toContain("/rsvp/live#");
});

test("a link whose published form is behind the guest list is not offered", async () => {
  matching.mockResolvedValue(new Map());
  const before = wedding({ a: ann }, { links: { l: settings } });
  useRsvpLinks.setState({ links: [await published(before, "l")], answers: [] });
  const bea = { id: "b", firstName: "Bea", rsvpStatus: "pending", familyId: "f1" };
  expect(await linkFor(wedding({ a: ann, b: bea }, { links: { l: settings } }), [ann, bea])).toBeNull();
});

test("a plus-one in the household does not cost it its link", async () => {
  matching.mockResolvedValue(new Map());
  const guest = { id: "p", firstName: "Pat", rsvpStatus: "pending", familyId: "f1", plusOneOf: "a" };
  const doc = wedding({ a: ann, p: guest }, { links: { l: settings } });
  useRsvpLinks.setState({ links: [await published(doc, "l")], answers: [] });
  expect(await linkFor(doc, [guest, ann])).toContain("&h=f1");
  expect(await linkFor(doc, [guest])).toBeNull();
});

test("a matching failure is cleared by a later match that works", async () => {
  useRsvpLinks.setState({ links: undefined, answers: [] });
  matching.mockRejectedValue(new Error("no crypto"));
  const { result, rerender } = renderHook(({ doc }) => useReplies(doc), { initialProps: { doc: wedding({ a: ann }) } });
  await waitFor(() => expect(result.current.wait).toContain("could not be worked out"));
  matching.mockResolvedValue(new Map());
  rerender({ doc: wedding({ a: ann, b: { id: "b", firstName: "Bea", rsvpStatus: "pending" } }) });
  await waitFor(() => expect(result.current.wait).toBeNull());
});

test("a link check that failed stays said when the matching works afterwards", async () => {
  let finish!: (map: Map<string, Guest>) => void;
  matching.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  // No secret: the published form cannot be rebuilt to compare.
  const doc = migrate({ ...emptyKnotwork(), guests: { a: ann }, rsvp: { links: { l: settings } } });
  useRsvpLinks.setState({ links: [{ linkId: "l", token: "l", key: "k", fingerprint: "", closesAt: null, acceptsLate: false, publishedAt: "" }], answers: [] });
  const { result } = renderHook(() => useReplies(doc));
  await waitFor(() => expect(result.current.wait).toContain("could not be worked out"));
  await act(async () => finish(new Map()));
  expect(result.current.wait).toContain("could not be worked out");
});
