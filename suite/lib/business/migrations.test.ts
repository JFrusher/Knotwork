// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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

/** The kinds on record for an account, read by that account itself. */
const kinds = async (user: string) => {
  await actAs(db, user);
  return (await db.query<{ kind: string }>("select kind from business_accounts order by kind")).rows.map((row) => row.kind);
};
const claim = (kind: string) => db.query("select claim_business_kind($1)", [kind]);
const wedding = async (role: "partner" | "planner") => (await db.query<{ id: string }>("select create_wedding($1) as id", [role])).rows[0]!.id;
const supplierLink = async (weddingId: string) =>
  (await db.query<{ token: string }>("select * from publish_supplier_link($1, 't1', 'the-key', 'sealed', 'iv', 'print')", [weddingId])).rows[0]!.token;

test("publishing a venue page, a supplier card, a planner page or a client records the kind", async () => {
  const venue = await userExists(db, "venue@example.com");
  const florist = await userExists(db, "florist@example.com");
  const planner = await userExists(db, "planner@example.com");
  const other = await userExists(db, "other@example.com");

  await actAs(db, venue);
  await db.query("insert into venue_pages (content) values ('{}')");
  await actAs(db, florist);
  await db.query("insert into supplier_cards (content) values ('{}')");
  await actAs(db, planner);
  await db.query("insert into planner_clients (owner, content) values ($1, '{}')", [planner]);
  await actAs(db, other);
  await db.query("insert into planner_pages (owner, slug, content) values ($1, 'other-planner', '{}')", [other]);

  expect(await kinds(venue)).toEqual(["venue"]);
  expect(await kinds(florist)).toEqual(["supplier"]);
  expect(await kinds(planner)).toEqual(["planner"]);
  expect(await kinds(other)).toEqual(["planner"]);
});

test("a planner's place on a wedding records the kind, and one of the couple gets none", async () => {
  const couple = await userExists(db, "couple@example.com");
  const planner = await userExists(db, "planner@example.com");

  await actAs(db, couple);
  await wedding("partner");
  await actAs(db, planner);
  await wedding("planner");

  expect(await kinds(couple)).toEqual([]);
  expect(await kinds(planner)).toEqual(["planner"]);
});

test("keeping a link makes a supplier, but not of one of the couple or of a venue", async () => {
  const couple = await userExists(db, "couple@example.com");
  const friend = await userExists(db, "friend@example.com");
  const florist = await userExists(db, "florist@example.com");
  const venue = await userExists(db, "venue@example.com");

  await actAs(db, couple);
  const token = await supplierLink(await wedding("partner"));
  await actAs(db, friend);
  await wedding("partner");
  await db.query("select keep_supplier_link($1, 'the-key')", [token]);
  await actAs(db, florist);
  await db.query("select keep_supplier_link($1, 'the-key')", [token]);
  await actAs(db, venue);
  await db.query("insert into venue_pages (content) values ('{}')");
  await db.query("select keep_supplier_link($1, 'the-key')", [token]);

  expect(await kinds(friend)).toEqual([]);
  expect(await kinds(florist)).toEqual(["supplier"]);
  expect(await kinds(venue)).toEqual(["venue"]);
});

test("an account with nothing published can claim a kind, unless it is one of a couple with none", async () => {
  const couple = await userExists(db, "couple@example.com");
  const venue = await userExists(db, "venue@example.com");

  await actAs(db, venue);
  await claim("venue");
  await claim("venue");
  expect(await kinds(venue)).toEqual(["venue"]);

  await actAs(db, couple);
  await wedding("partner");
  await expect(claim("venue")).rejects.toThrow(/couple/);
  expect(await kinds(couple)).toEqual([]);

  await actAs(db, null);
  await expect(claim("venue")).rejects.toThrow(/permission denied/);
});

test("nobody writes the table directly or reads another account's kind", async () => {
  const venue = await userExists(db, "venue@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await actAs(db, venue);
  await claim("venue");

  expect(await kinds(stranger)).toEqual([]);
  await expect(db.query("insert into business_accounts (user_id, kind) values ($1, 'venue')", [stranger])).rejects.toThrow(/permission denied/);
  await expect(db.query("delete from business_accounts")).rejects.toThrow(/permission denied/);
  await expect(db.query("select add_business_kind($1, 'venue')", [stranger])).rejects.toThrow(/permission denied/);
});

test("accounts made before the table get their kinds when it arrives", async () => {
  const marked = await userExists(db, "marked@example.com");
  const both = await userExists(db, "both@example.com");
  const keeper = await userExists(db, "keeper@example.com");
  const couple = await userExists(db, "couple@example.com");

  await actAs(db, couple);
  const weddingId = await wedding("partner");
  const token = await supplierLink(weddingId);
  await actAs(db, keeper);
  await db.query("select keep_supplier_link($1, 'the-key')", [token]);
  await actAs(db, both);
  await wedding("partner");
  await db.query("insert into supplier_cards (content) values ('{}')");

  await db.exec("reset role;");
  await db.query(`update auth.users set raw_user_meta_data = '{"venue": true}' where id = $1`, [marked]);
  // As if the migration had only now run over these accounts.
  await db.exec("delete from business_accounts;");
  const folder = join(process.cwd(), "..", "supabase", "migrations");
  const file = readdirSync(folder).find((name) => name.endsWith("_business_accounts.sql"))!;
  await db.exec(readFileSync(join(folder, file), "utf8"));

  expect(await kinds(marked)).toEqual(["venue"]);
  expect(await kinds(both)).toEqual(["supplier"]);
  expect(await kinds(keeper)).toEqual(["supplier"]);
  expect(await kinds(couple)).toEqual([]);
});
