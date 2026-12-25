// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000 });

test("a planner's bills are theirs alone, sit under their own clients and go with them", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  const client = crypto.randomUUID();
  const add = (owner: string) => db.query("insert into planner_bills (owner, client_id, content) values ($1, $2, '{}')", [owner, client]);
  const seen = async () => (await db.query("select id from planner_bills")).rows.length;

  await actAs(db, planner);
  await db.query("insert into planner_clients (id, owner, content) values ($1, $2, '{}')", [client, planner]);
  await add(planner);

  await actAs(db, stranger);
  expect(await seen()).toBe(0);
  await expect(add(stranger)).rejects.toThrow(/row-level security/);
  await expect(add(planner)).rejects.toThrow(/row-level security/);

  await actAs(db, null);
  await expect(seen()).rejects.toThrow(/permission denied/);

  await actAs(db, planner);
  expect(await seen()).toBe(1);
  await db.query("delete from planner_clients where id = $1", [client]);
  expect(await seen()).toBe(0);
  await db.close();
});

test("a planner cannot have two quotes, or two invoices, with one number", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const client = crypto.randomUUID();
  const add = (kind: string, number: string) =>
    db.query("insert into planner_bills (owner, client_id, content) values ($1, $2, $3)", [planner, client, { kind, number }]);
  await actAs(db, planner);
  await db.query("insert into planner_clients (id, owner, content) values ($1, $2, '{}')", [client, planner]);
  await add("invoice", "2026-001");
  await add("quote", "2026-001");
  await expect(add("invoice", "2026-001")).rejects.toThrow(/duplicate key/);
  await db.close();
});
