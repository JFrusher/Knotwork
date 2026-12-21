// @vitest-environment node
import { createHash } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

let db: PGlite;
let ids: Map<string, string>;
beforeEach(async () => {
  db = await everyMigration();
  ids = new Map();
});

/** The same user every time for one email: `userExists` makes a new one on each call. */
async function who(email: string): Promise<string> {
  const known = ids.get(email) ?? (await userExists(db, email));
  ids.set(email, known);
  return known;
}
afterEach(async () => {
  await db.close();
});

/** A wedding for `email`, on `date` ("" for none). Leaves the session as that user. */
async function weddingOn(date: string, email = "alice@example.com"): Promise<string> {
  await actAs(db, await who(email));
  const { rows } = await db.query<{ create_wedding: string }>("select create_wedding('partner')");
  const wedding = rows[0]!.create_wedding;
  await db.query("select * from save_wedding_document($1, $2, 0)", [wedding, JSON.stringify({ event: { date } })]);
  return wedding;
}

const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const linkKeys = new Map<string, string>();
const proofOf = (token: string, key = linkKeys.get(token)!) => createHash("sha256").update(`${key}:${token}`).digest("hex");
const publish = async (wedding: string, link: string, key: string, sealed: string, closesAt: string | null = null, acceptsLate = false) => {
  const out = await db.query<{ token: string }>("select * from publish_rsvp_link($1, $2, $3, $4, 'iv', 'fp', $5, $6)", [wedding, link, key, sealed, closesAt, acceptsLate]);
  if (out.rows[0]) linkKeys.set(out.rows[0].token, key);
  return out;
};
const readLink = (token: string) => db.query<{ ciphertext: string; closed: boolean }>("select * from read_rsvp_link($1)", [token]);
const submit = (token: string, key: string, sealed: string) => db.query("select submit_rsvp($1, $2, $3, 'iv', $4)", [token, key, sealed, proofOf(token)]);
const answers = (wedding: string) =>
  db.query<{ response_key: string; ciphertext: string; applied_at: Date | null; late: boolean; previous: Array<{ ciphertext: string }> }>(
    "select response_key, ciphertext, applied_at, late, previous from rsvp_responses where wedding_id = $1 order by response_key",
    [wedding],
  );
const asAlice = async () => actAs(db, await who("alice@example.com"));

test("a member publishes several links; a guest reads only the sealed form, by token", async () => {
  const wedding = await weddingOn(day(30));
  const work = (await publish(wedding, "work", "key-1", "sealed-work")).rows[0]!.token;
  const family = (await publish(wedding, "family", "key-2", "sealed-family")).rows[0]!.token;
  expect(work).not.toBe(family);

  await actAs(db, null);
  expect((await readLink(work)).rows).toMatchObject([{ ciphertext: "sealed-work", closed: false }]);
  await expect(db.query("select * from rsvp_links")).rejects.toThrow();
  await expect(db.query("select * from rsvp_responses")).rejects.toThrow();
});

test("a republish keeps the token; under another key it changes nothing; strangers cannot publish or take down", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed-1")).rows[0]!.token;
  expect((await publish(wedding, "work", "key-1", "sealed-2")).rows[0]!.token).toBe(token);
  expect((await publish(wedding, "work", "key-2", "sealed-other")).rows).toEqual([]);

  await actAs(db, await who("mallory@example.com"));
  await expect(publish(wedding, "work", "key-1", "sealed-mallory")).rejects.toThrow();
  await expect(db.query("select take_down_rsvp_link($1, 'work')", [wedding])).rejects.toThrow();
  await actAs(db, null);
  expect((await readLink(token)).rows).toMatchObject([{ ciphertext: "sealed-2" }]);
});

test("a wedding holds at most 20 links", async () => {
  const wedding = await weddingOn(day(30));
  for (let i = 0; i < 20; i++) await publish(wedding, `link-${i}`, "key", "sealed");
  await expect(publish(wedding, "one-too-many", "key", "sealed")).rejects.toThrow(/too many links/);
  await publish(wedding, "link-3", "key", "sealed again");
});

test("an answer is one row per guest: a second replaces the first and keeps it in the history", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await submit(token, "guest-1", "no");
  await submit(token, "guest-2", "yes");

  await asAlice();
  const rows = (await answers(wedding)).rows;
  expect(rows.map((r) => [r.response_key, r.ciphertext])).toEqual([["guest-1", "no"], ["guest-2", "yes"]]);
  expect(rows[0]!.previous.map((p) => p.ciphertext)).toEqual(["yes"]);
});

test("the history keeps the last five earlier answers, newest first", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  for (let i = 1; i <= 8; i++) await submit(token, "guest-1", `answer${i}`);
  await asAlice();
  const row = (await answers(wedding)).rows[0]!;
  expect(row.ciphertext).toBe("answer8");
  expect(row.previous.map((p) => p.ciphertext)).toEqual(["answer7", "answer6", "answer5", "answer4", "answer3"]);
});

test("after the reply-by moment the server refuses answers, unless the couple accepts late ones, which are marked", async () => {
  const wedding = await weddingOn(day(30));
  const hard = (await publish(wedding, "hard", "key-1", "sealed", "2020-01-01T00:00:00Z", false)).rows[0]!.token;
  const soft = (await publish(wedding, "soft", "key-2", "sealed", "2020-01-01T00:00:00Z", true)).rows[0]!.token;
  const open = (await publish(wedding, "open", "key-3", "sealed", "2999-01-01T00:00:00Z", false)).rows[0]!.token;

  await actAs(db, null);
  expect((await readLink(hard)).rows).toMatchObject([{ closed: true }]);
  expect((await readLink(soft)).rows).toMatchObject([{ closed: false }]);
  await expect(submit(hard, "guest-1", "yes")).rejects.toThrow(/closed/);
  await submit(soft, "guest-2", "yes");
  await submit(open, "guest-3", "yes");

  await asAlice();
  expect((await answers(wedding)).rows.map((r) => [r.response_key, r.late])).toEqual([["guest-2", true], ["guest-3", false]]);
});

test("a link with answers not yet added to the guest list cannot be taken down", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await asAlice();
  await expect(db.query("select take_down_rsvp_link($1, 'work')", [wedding])).rejects.toThrow(/waiting/);
  const { submitted_at } = (await db.query<{ submitted_at: Date }>("select submitted_at from rsvp_responses")).rows[0]!;
  await db.query("select mark_rsvp_applied($1, array['guest-1'], $2)", [wedding, [submitted_at]]);
  await db.query("select take_down_rsvp_link($1, 'work')", [wedding]);
  expect((await db.query("select 1 from rsvp_links")).rows).toHaveLength(0);
});

test("deleting an answer names the version seen: a newer one that arrived meanwhile stays", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await asAlice();
  const seen = (await db.query<{ submitted_at: Date }>("select submitted_at from rsvp_responses")).rows[0]!.submitted_at;
  await actAs(db, null);
  await db.exec("select pg_sleep(0.01)");
  await submit(token, "guest-1", "no");
  await asAlice();
  expect((await db.query<{ n: number }>("select clear_rsvp_answers($1, array['guest-1'], $2) as n", [wedding, [seen]])).rows).toEqual([{ n: 0 }]);
  expect((await answers(wedding)).rows).toHaveLength(1);
  const now = (await db.query<{ submitted_at: Date }>("select submitted_at from rsvp_responses")).rows[0]!.submitted_at;
  expect((await db.query<{ n: number }>("select clear_rsvp_answers($1, array['guest-1'], $2) as n", [wedding, [now]])).rows).toEqual([{ n: 1 }]);
});

test("a taken-down link stops taking answers but keeps the ones it has", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await asAlice();
  const { submitted_at } = (await db.query<{ submitted_at: Date }>("select submitted_at from rsvp_responses")).rows[0]!;
  await db.query("select mark_rsvp_applied($1, array['guest-1'], $2)", [wedding, [submitted_at]]);
  await db.query("select take_down_rsvp_link($1, 'work')", [wedding]);

  await actAs(db, null);
  await expect(submit(token, "guest-2", "yes")).rejects.toThrow(/not live/);
  await asAlice();
  expect((await answers(wedding)).rows).toHaveLength(1);
});

test("answers are read only by the wedding's members", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");

  await actAs(db, await who("mallory@example.com"));
  expect((await answers(wedding)).rows).toEqual([]);
  await expect(db.query("select mark_rsvp_applied($1, array['guest-1'], array[now()])", [wedding])).rejects.toThrow();
  await expect(db.query("select clear_rsvp_answers($1, array['guest-1'], array[now()])", [wedding])).rejects.toThrow();
});

test("marking an answer applied skips one that was replaced after it was read", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await submit(token, "guest-2", "yes");
  await asAlice();
  const read = (await db.query<{ response_key: string; submitted_at: Date }>("select response_key, submitted_at from rsvp_responses order by response_key")).rows;

  await actAs(db, null);
  await db.exec("select pg_sleep(0.01)");
  await submit(token, "guest-2", "no");

  await asAlice();
  await db.query("select mark_rsvp_applied($1, $2, $3)", [wedding, read.map((r) => r.response_key), read.map((r) => r.submitted_at)]);
  expect((await answers(wedding)).rows.map((r) => [r.response_key, r.applied_at !== null])).toEqual([["guest-1", true], ["guest-2", false]]);
});

test("a newer answer clears the applied mark", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await asAlice();
  const { submitted_at } = (await db.query<{ submitted_at: Date }>("select submitted_at from rsvp_responses")).rows[0]!;
  await db.query("select mark_rsvp_applied($1, array['guest-1'], $2)", [wedding, [submitted_at]]);
  await actAs(db, null);
  await submit(token, "guest-1", "no");
  await asAlice();
  expect((await answers(wedding)).rows[0]!.applied_at).toBeNull();
});

test("a wedding holds at most 1,500 unapplied answers; a known guest can still change theirs", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await db.exec("reset role");
  await db.exec(`
    insert into rsvp_responses (wedding_id, response_key, link_id, ciphertext, iv, submitted_at)
    select '${wedding}', 'bulk-' || n, 'work', 'x', 'iv', now() - interval '1 hour' from generate_series(1, 1500) n
  `);
  await actAs(db, null);
  await expect(submit(token, "newcomer", "yes")).rejects.toThrow(/too many answers/);
  await submit(token, "bulk-1", "changed");
});

test("a link and its answers run out the day after the wedding, and the sweep deletes them", async () => {
  const past = await weddingOn(day(-2));
  const pastToken = (await publish(past, "work", "key-1", "sealed")).rows[0]!.token;
  const current = await weddingOn(day(30), "bob@example.com");
  const currentToken = (await publish(current, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await db.exec("reset role");
  await db.exec(`insert into rsvp_responses (wedding_id, response_key, link_id, ciphertext, iv) values ('${past}', 'guest-1', 'work', 'x', 'iv')`);

  await actAs(db, null);
  expect((await readLink(pastToken)).rows).toEqual([]);
  await expect(submit(pastToken, "guest-2", "yes")).rejects.toThrow(/not live/);
  expect((await readLink(currentToken)).rows).toHaveLength(1);

  await expect(db.query("select sweep_rsvp()")).rejects.toThrow();
  await db.exec("reset role");
  // The past wedding's link and its one answer.
  expect((await db.query("select sweep_rsvp() as swept")).rows).toEqual([{ swept: 2 }]);
  expect((await db.query<{ wedding_id: string }>("select wedding_id from rsvp_links")).rows.map((r) => r.wedding_id)).toEqual([current]);
  expect((await db.query("select * from rsvp_responses")).rows).toEqual([]);
});

test("retention: an applied answer goes after 30 days, an unapplied one after 180, newer ones stay", async () => {
  const wedding = await weddingOn(day(300));
  await publish(wedding, "work", "key-1", "sealed");
  await db.exec("reset role");
  await db.exec(`
    insert into rsvp_responses (wedding_id, response_key, link_id, ciphertext, iv, submitted_at, applied_at) values
      ('${wedding}', 'applied-old', 'work', 'x', 'iv', now() - interval '40 days', now() - interval '31 days'),
      ('${wedding}', 'applied-new', 'work', 'x', 'iv', now() - interval '40 days', now() - interval '29 days'),
      ('${wedding}', 'unapplied-old', 'work', 'x', 'iv', now() - interval '181 days', null),
      ('${wedding}', 'unapplied-new', 'work', 'x', 'iv', now() - interval '179 days', null)
  `);
  expect((await db.query("select sweep_rsvp() as swept")).rows).toEqual([{ swept: 2 }]);
  expect((await db.query<{ response_key: string }>("select response_key from rsvp_responses order by 1")).rows.map((r) => r.response_key)).toEqual(["applied-new", "unapplied-new"]);
});

test("answers arriving faster than 120 a minute are refused, whichever server took them", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await db.exec("reset role");
  await db.exec(`
    insert into rsvp_responses (wedding_id, response_key, link_id, ciphertext, iv)
    select '${wedding}', 'burst-' || n, 'work', 'x', 'iv' from generate_series(1, 120) n
  `);
  await actAs(db, null);
  await expect(submit(token, "one-more", "yes")).rejects.toThrow(/slow down/);
  await db.exec("reset role");
  await db.exec("update rsvp_responses set submitted_at = now() - interval '2 minutes'");
  await actAs(db, null);
  await submit(token, "one-more", "yes");
});

test("the table checks the shape of what guests write, so calling the function directly gets no further", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await expect(db.query("select submit_rsvp($1, 'g', 'eWVz', $2, $3)", [token, "A".repeat(33), proofOf(token)])).rejects.toThrow();
  await expect(db.query("select submit_rsvp($1, 'g', 'not base64!', 'aXY=', $2)", [token, proofOf(token)])).rejects.toThrow();
  await expect(db.query("select submit_rsvp($1, 'g', $2, 'aXY=', $3)", [token, "A".repeat(60_001), proofOf(token)])).rejects.toThrow();
});

test("an answer needs proof of the link's key, not just its token", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await expect(db.query("select submit_rsvp($1, 'g', 'eWVz', 'aXY=', $2)", [token, proofOf(token, "other-key")])).rejects.toThrow(/not live/);
  await expect(db.query("select submit_rsvp($1, 'g', 'eWVz', 'aXY=', null)", [token])).rejects.toThrow(/not live/);
  await db.query("select submit_rsvp($1, 'g', 'eWVz', 'aXY=', $2)", [token, proofOf(token)]);
});

test("one link cannot fill the inbox: 600 answers, then only people already in it can change theirs", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await db.exec("reset role");
  await db.exec(`
    insert into rsvp_responses (wedding_id, response_key, link_id, ciphertext, iv, submitted_at)
    select '${wedding}', 'bulk-' || n, 'work', 'x', 'iv', now() - interval '1 hour' from generate_series(1, 600) n
  `);
  await actAs(db, null);
  await expect(submit(token, "newcomer", "yes")).rejects.toThrow(/too many answers/);
  await submit(token, "bulk-1", "changed");
});

test("marking applied counts what it marked, and tolerates a browser's millisecond clock", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "eWVz");
  await asAlice();
  await db.exec("reset role");
  await db.exec("update rsvp_responses set submitted_at = timestamptz '2026-12-21 10:00:00.123456+00'");
  await asAlice();
  const marked = (key: string, at: string) => db.query<{ n: number }>("select mark_rsvp_applied($1, array[$2], array[$3::timestamptz]) as n", [wedding, key, at]);
  expect((await marked("guest-1", "2026-12-21T10:00:00.123Z")).rows).toEqual([{ n: 1 }]);
  expect((await marked("guest-1", "2026-12-21T10:00:00.124Z")).rows).toEqual([{ n: 0 }]);
  expect((await marked("nobody", "2026-12-21T10:00:00.123Z")).rows).toEqual([{ n: 0 }]);
});

test("only the guest-facing functions are open to anonymous callers", async () => {
  const { rows } = await db.query(`
    select has_function_privilege('anon', 'read_rsvp_link(text)', 'execute') as read,
           has_function_privilege('anon', 'submit_rsvp(text, text, text, text, text)', 'execute') as submit,
           has_function_privilege('anon', 'mark_rsvp_applied(uuid, text[], timestamptz[])', 'execute') as mark,
           has_function_privilege('anon', 'clear_rsvp_answers(uuid, text[], timestamptz[])', 'execute') as clear,
           has_function_privilege('anon', 'publish_rsvp_link(uuid, text, text, text, text, text, timestamptz, boolean)', 'execute') as publish,
           has_function_privilege('authenticated', 'sweep_rsvp()', 'execute') as sweep
  `);
  expect(rows).toEqual([{ read: true, submit: true, mark: false, clear: false, publish: false, sweep: false }]);
});

test("a wedding deleted with its last member's account takes its links and answers with it", async () => {
  const wedding = await weddingOn(day(30));
  const token = (await publish(wedding, "work", "key-1", "sealed")).rows[0]!.token;
  await actAs(db, null);
  await submit(token, "guest-1", "yes");
  await asAlice();
  await db.query("select delete_my_account()");
  await actAs(db, null);
  expect((await readLink(token)).rows).toEqual([]);
  await db.exec("reset role");
  expect((await db.query("select * from rsvp_responses")).rows).toEqual([]);
});
