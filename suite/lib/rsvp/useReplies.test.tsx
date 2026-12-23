import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import type { Guest } from "@/lib/model/types";

const matching = vi.hoisted(() => vi.fn());
vi.mock("./apply", () => ({ guestsByKey: matching }));
const { useReplies } = await import("./useReplies");
const { useRsvpLinks } = await import("./links");

afterEach(cleanup);

const wedding = (guests: Record<string, unknown>, rsvp: Record<string, unknown> = {}) => migrate({ ...emptyKnotwork(), guests, rsvp });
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

test("a published link that has closed is passed over for one that can still be answered", async () => {
  matching.mockResolvedValue(new Map());
  const settings = { name: "", mode: "named", scope: { kind: "all" }, closesAt: null, acceptsLate: false };
  const doc = wedding({ a: ann }, { links: { old: settings, live: settings } });
  const held = (linkId: string, closesAt: string | null) => ({ linkId, token: linkId, key: "k", fingerprint: "", closesAt, acceptsLate: false, publishedAt: "" });
  useRsvpLinks.setState({ links: [held("old", "2000-01-01T00:00:00Z"), held("live", null)], answers: [] });
  const { result } = renderHook(() => useReplies(doc));
  await waitFor(() => expect(result.current.wait).toBeNull());
  expect(result.current.replyLink([ann as unknown as Guest])).toContain("/rsvp/live#");
});
