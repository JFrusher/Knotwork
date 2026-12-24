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

test("a planner's record is read and changed by nobody else, not even the couple on that wedding", async () => {
  const planner = await userExists(db, "planner@example.com");
  const couple = await userExists(db, "couple@example.com");
  await actAs(db, couple);
  const wedding = (await db.query<{ create_wedding: string }>("select create_wedding('partner')")).rows[0]!.create_wedding;

  await actAs(db, planner);
  await db.query("insert into planner_clients (owner, wedding_id, content) values ($1, $2, '{\"notes\":\"mine\"}')", [planner, wedding]);

  await actAs(db, couple);
  expect((await db.query("select * from planner_clients")).rows).toEqual([]);
  await db.query("update planner_clients set content = '{}'");
  await db.query("delete from planner_clients");
  await expect(db.query("insert into planner_clients (owner, content) values ($1, '{}')", [planner])).rejects.toThrow(/row-level security/);

  await actAs(db, planner);
  expect((await db.query("select content from planner_clients")).rows).toEqual([{ content: { notes: "mine" } }]);
});

test("deleting the wedding leaves the planner their record", async () => {
  const planner = await userExists(db, "planner@example.com");
  await actAs(db, planner);
  const wedding = (await db.query<{ create_wedding: string }>("select create_wedding('planner')")).rows[0]!.create_wedding;
  await db.query("insert into planner_clients (owner, wedding_id, content) values ($1, $2, '{}')", [planner, wedding]);

  await db.exec("reset role");
  await db.query("delete from account_weddings where id = $1", [wedding]);

  await actAs(db, planner);
  expect((await db.query("select wedding_id from planner_clients")).rows).toEqual([{ wedding_id: null }]);
});
