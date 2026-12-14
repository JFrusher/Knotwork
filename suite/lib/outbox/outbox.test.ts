import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { readOutbox, readSent, recipient, ways, without, withDrafts, withSentAt } from "./outbox";

const doc = (extra: Record<string, unknown>) => migrate({ ...emptyKnotwork(), ...extra });

test("drafts land in the tray, and come out once sent", () => {
  const outbox = withDrafts({}, [{ to: { kind: "team", id: "t1" }, subject: "Hi", body: "Hello", from: "charis" }], "2026-12-04T10:00:00Z");
  const [message] = readOutbox(doc({ outbox }));
  expect(message).toMatchObject({ to: { kind: "team", id: "t1" }, subject: "Hi", from: "charis", addedAt: "2026-12-04T10:00:00Z" });
  expect(readOutbox(doc({ outbox: without(outbox, message!.id) }))).toEqual([]);
});

test("a malformed message is skipped, not shown half-formed", () => {
  expect(readOutbox(doc({ outbox: { messages: [{ id: "x", to: { kind: "nobody", id: "1" } }] } }))).toEqual([]);
});

test("the address is looked up at sending time; someone gone has none", () => {
  const wedding = doc({ crew: { teams: [{ id: "t1", name: "Florist", email: "f@example.com", phone: "07700900000" }] } });
  const who = recipient(wedding, { kind: "team", id: "t1" });
  expect(who).toEqual({ name: "Florist", email: "f@example.com", phone: "07700900000" });
  expect(recipient(wedding, { kind: "team", id: "gone" })).toBeNull();
  const via = ways(who!, { id: "m", to: { kind: "team", id: "t1" }, subject: "S", body: "B", from: "you", addedAt: "" }).map((r) => r.via);
  expect(via).toContain("email");
});

test("a sent message leaves the tray for the archive, and undo brings it back", () => {
  const outbox = withDrafts({}, [{ to: { kind: "team", id: "t1" }, subject: "Hi", body: "Hello", from: "you" }], "2026-12-04T10:00:00Z");
  const id = readOutbox(doc({ outbox }))[0]!.id;
  const sent = doc({ outbox: withSentAt(outbox, id, "2026-12-05T10:00:00Z") });
  expect(readOutbox(sent)).toEqual([]);
  expect(readSent(sent)).toMatchObject([{ id, sentAt: "2026-12-05T10:00:00Z" }]);
  const back = doc({ outbox: withSentAt(sent.outbox, id, null) });
  expect(readOutbox(back)).toHaveLength(1);
  expect(readSent(back)).toEqual([]);
});
