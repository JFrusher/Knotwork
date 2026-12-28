// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

let db: PGlite;
beforeEach(async () => {
  db = await everyMigration();
});
afterEach(async () => {
  await db.close();
});

const keep = (token: string, key: string) => db.query<{ ok: boolean }>("select keep_supplier_link($1, $2) as ok", [token, key]);
const kept = async () => (await db.query<{ token: string }>("select * from read_kept_supplier_links()")).rows.map((row) => row.token);

test("a business keeps a link only with its key, sees only its own, and loses it when the couple take it down", async () => {
  const couple = await userExists(db, "couple@example.com");
  const florist = await userExists(db, "florist@example.com");
  const other = await userExists(db, "other@example.com");

  await actAs(db, couple);
  const wedding = (await db.query<{ id: string }>("select create_wedding() as id")).rows[0]!.id;
  const { token } = (
    await db.query<{ token: string }>("select * from publish_supplier_link($1, 't1', 'the-key', 'sealed', 'iv', 'print')", [wedding])
  ).rows[0]!;

  await actAs(db, florist);
  expect((await keep(token, "wrong")).rows[0]!.ok).toBe(false);
  await expect(db.query("insert into kept_supplier_links (token) values ($1)", [token])).rejects.toThrow(/permission denied/);
  expect((await keep(token, "the-key")).rows[0]!.ok).toBe(true);
  expect((await keep(token, "the-key")).rows[0]!.ok).toBe(true);
  expect(await kept()).toEqual([token]);

  await actAs(db, other);
  expect(await kept()).toEqual([]);
  expect((await db.query("delete from kept_supplier_links")).affectedRows).toBe(0);

  await actAs(db, null);
  await expect(keep(token, "the-key")).rejects.toThrow(/permission denied/);
  await expect(db.query("select * from read_kept_supplier_links()")).rejects.toThrow(/permission denied/);

  await actAs(db, couple);
  await db.query("select take_down_supplier_link($1, 't1')", [wedding]);
  await actAs(db, florist);
  expect(await kept()).toEqual([]);
  expect((await db.query("select * from kept_supplier_links")).rows).toEqual([]);
});

test("removing someone from the wedding still works once a link is kept, and the keeper lets go of it", async () => {
  const couple = await userExists(db, "couple@example.com");
  const planner = await userExists(db, "planner@example.com");
  const florist = await userExists(db, "florist@example.com");

  await actAs(db, couple);
  const wedding = (await db.query<{ id: string }>("select create_wedding() as id")).rows[0]!.id;
  const { token } = (
    await db.query<{ token: string }>("select * from publish_supplier_link($1, 't1', 'the-key', 'sealed', 'iv', 'print')", [wedding])
  ).rows[0]!;
  await db.exec("reset role;");
  await db.query("insert into wedding_members (user_id, wedding_id, role) values ($1, $2, 'planner')", [planner, wedding]);

  await actAs(db, florist);
  await keep(token, "the-key");

  await actAs(db, couple);
  await db.query("select remove_member_and_renew_links($1, $2)", [wedding, planner]);

  await actAs(db, florist);
  expect(await kept()).toEqual([]);
});

test("a link shared by email is found by that confirmed account alone, can be removed, and is unshared when renewed", async () => {
  const couple = await userExists(db, "couple@example.com");
  const planner = await userExists(db, "planner@example.com");
  const florist = await userExists(db, "florist@example.com");
  const other = await userExists(db, "other@example.com");
  await db.query("insert into auth.users (id, email) values (gen_random_uuid(), 'unconfirmed@example.com')");
  const unconfirmed = (await db.query<{ id: string }>("select id from auth.users where email = 'unconfirmed@example.com'")).rows[0]!.id;

  await actAs(db, couple);
  const wedding = (await db.query<{ id: string }>("select create_wedding() as id")).rows[0]!.id;
  const { token } = (
    await db.query<{ token: string }>("select * from publish_supplier_link($1, 't1', 'the-key', 'sealed', 'iv', 'print')", [wedding])
  ).rows[0]!;

  await actAs(db, other);
  await expect(db.query("select set_supplier_link_email($1, 't1', 'other@example.com')", [wedding])).rejects.toThrow(/not a member/);

  await actAs(db, couple);
  await db.query("select set_supplier_link_email($1, 't1', 'Florist@Example.com')", [wedding]);

  await actAs(db, other);
  expect(await kept()).toEqual([]);
  await db.query("select drop_kept_supplier_link($1)", [token]);
  expect((await db.query("select * from kept_supplier_links")).rows).toEqual([]);

  await actAs(db, florist);
  expect(await kept()).toEqual([token]);
  await db.query("select drop_kept_supplier_link($1)", [token]);
  expect(await kept()).toEqual([]);
  await keep(token, "the-key");
  expect(await kept()).toEqual([token]);

  await actAs(db, couple);
  await db.query("select set_supplier_link_email($1, 't1', 'unconfirmed@example.com')", [wedding]);
  await actAs(db, unconfirmed);
  expect(await kept()).toEqual([]);

  await db.exec("reset role;");
  await db.query("insert into wedding_members (user_id, wedding_id, role) values ($1, $2, 'planner')", [planner, wedding]);
  await actAs(db, couple);
  await db.query("select remove_member_and_renew_links($1, $2)", [wedding, planner]);
  expect((await db.query("select shared_email from supplier_links")).rows).toEqual([{ shared_email: null }]);
});

test("connecting from a venue's page puts the sheet on that venue's bookings, and only a member with the key can", async () => {
  const couple = await userExists(db, "couple@example.com");
  const venue = await userExists(db, "venue@example.com");
  const other = await userExists(db, "other@example.com");
  const connect = async (page: string, token: string, key: string, seen = "print") =>
    (await db.query<{ ok: boolean }>("select connect_venue($1, $2, $3, $4) as ok", [page, token, key, seen])).rows[0]!.ok;

  await actAs(db, venue);
  const page = (await db.query<{ token: string }>("insert into venue_pages (content) values ('{}') returning token")).rows[0]!.token;

  await actAs(db, couple);
  const wedding = (await db.query<{ id: string }>("select create_wedding() as id")).rows[0]!.id;
  const { token } = (
    await db.query<{ token: string }>("select * from publish_supplier_link($1, 't1', 'the-key', 'sealed', 'iv', 'print')", [wedding])
  ).rows[0]!;

  await actAs(db, other);
  expect(await connect(page, token, "the-key")).toBe(false);

  await actAs(db, couple);
  expect(await connect(page, token, "wrong")).toBe(false);
  expect(await connect("no-such-page", token, "the-key")).toBe(false);
  // A partner's device sends a different sheet between this one publishing and connecting.
  await db.query("select republish_supplier_link($1, $2, 'the-key', 'theirs', 'iv2', 'other')", [wedding, token]);
  expect(await connect(page, token, "the-key")).toBe(false);
  await db.query("select republish_supplier_link($1, $2, 'the-key', 'sealed', 'iv3', 'print')", [wedding, token]);
  expect(await connect(page, token, "the-key")).toBe(true);

  await actAs(db, venue);
  expect(await kept()).toEqual([token]);
  await db.query("select drop_kept_supplier_link($1)", [token]);
  await actAs(db, couple);
  expect(await connect(page, token, "the-key")).toBe(true);
  await actAs(db, venue);
  expect(await kept()).toEqual([token]);

  await actAs(db, couple);
  await db.query("select take_down_supplier_link($1, 't1')", [wedding]);
  await actAs(db, venue);
  expect(await kept()).toEqual([]);

  await actAs(db, couple);
  // Taken down: a republish finds nothing, and makes nothing.
  expect((await db.query("select * from republish_supplier_link($1, $2, 'the-key', 'sealed', 'iv4', 'print')", [wedding, token])).rows).toEqual([]);
  expect((await db.query("select 1 from supplier_links")).rows).toEqual([]);

  await actAs(db, other);
  await expect(db.query("select * from republish_supplier_link($1, $2, 'the-key', 'x', 'iv', 'p')", [wedding, token])).rejects.toThrow(/not a member/);

  await actAs(db, null);
  await expect(connect(page, token, "the-key")).rejects.toThrow(/permission denied/);
});
