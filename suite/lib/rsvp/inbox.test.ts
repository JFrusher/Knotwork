// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { newGuest } from "@/lib/model/factories";
import { importShareKey, newShareKey, seal } from "@/lib/share/crypto";
import { responseKey } from "./form";
import { newLink, readSecret, withLink, withSecret } from "./settings";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useRsvpLinks } = await import("./links");
const { acceptAnswers, discardAnswers, openAnswers } = await import("./inbox");

const base = migrate({
  guests: { ada: newGuest({ id: "ada", firstName: "Ada", lastName: "Example", assignedTableId: "t1" }) },
  rsvp: withLink(withSecret({}), { ...newLink("l"), apply: "straight" }),
});

let key = "";
let calls: Array<[string, string, unknown]> = [];
const sealed = async (name: string, guestId: string | null, extra: object = {}) => {
  const answer = { v: 1, name, status: "no", at: "2026-12-21T10:00:00.000Z", ...extra };
  const box = await seal(await importShareKey(key), answer);
  return { responseKey: guestId ? await responseKey(readSecret(base)!, guestId) : "stranger-key", linkId: "l", ...box, submittedAt: "2026-12-21T10:00:00.000Z", appliedAt: null, late: false, previous: [] };
};
const link = () => ({ linkId: "l", token: "t", key, fingerprint: "f", closesAt: null, acceptsLate: false, publishedAt: "2026-12-21T09:00:00Z" });

beforeEach(async () => {
  key = (await newShareKey()).encoded;
  calls = [];
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", doc: base, raw: base as unknown as Record<string, unknown> });
  useRsvpLinks.setState({ weddingId: "w1", links: [link()], answers: [], problem: null });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push([String(url), init?.method ?? "GET", init?.body ? JSON.parse(String(init.body)) : null]);
    return Response.json(init?.method ? { applied: 1 } : { links: [link()], answers: [] });
  }));
});
afterEach(() => vi.unstubAllGlobals());

test("an answer is opened, put in the guest list with the chair of a no emptied, and then marked applied", async () => {
  const answer = await sealed("Ada Example", "ada");
  const { items, unreadable } = await openAnswers(base, [link()], [answer]);
  expect(unreadable).toEqual([]);
  expect(items[0]).toMatchObject({ kind: "reply", straight: true, seated: true });
  await acceptAnswers(items);
  const ada = useKnotworkStore.getState().doc.guests["ada"]!;
  expect(ada).toMatchObject({ rsvpStatus: "declined", assignedTableId: null, rsvpAt: "2026-12-21T10:00:00.000Z" });
  expect(calls.find(([, method]) => method === "PATCH")![2]).toEqual({ weddingId: "w1", answers: [{ responseKey: answer.responseKey, submittedAt: answer.submittedAt }] });
});

test("a stranger is never straight, and an answer that will not open is counted, not dropped", async () => {
  const bad = { ...(await sealed("Ada Example", "ada")), ciphertext: "AAAA" };
  const { items, unreadable } = await openAnswers(base, [link()], [await sealed("Cy New", null), bad]);
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ kind: "new", straight: false });
  expect(unreadable).toHaveLength(1);
});

test("applied answers are not offered again, and deleting asks the server to", async () => {
  const done = { ...(await sealed("Ada Example", "ada")), appliedAt: "2026-12-21T11:00:00Z" };
  expect((await openAnswers(base, [link()], [done])).items).toEqual([]);
  const [item] = (await openAnswers(base, [link()], [await sealed("Ada Example", "ada")])).items;
  await discardAnswers([{ responseKey: item!.responseKey, submittedAt: item!.submittedAt }]);
  expect(calls.find(([, method]) => method === "DELETE")![2]).toEqual({ weddingId: "w1", answers: [{ responseKey: item!.responseKey, submittedAt: item!.submittedAt }] });
});

test("answers to questions and events the couple does not have are dropped", async () => {
  const answer = await sealed("Ada Example", "ada", { status: "yes", answers: { junk: "x" }, events: { nope: "yes" } });
  const { items } = await openAnswers(base, [link()], [answer]);
  expect(items[0]!.answer.answers).toEqual({});
  expect(items[0]!.answer.events).toEqual({});
});
