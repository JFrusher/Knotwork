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

test("only its owner can see or change a supplier card, and anyone with the link can read it", async () => {
  const supplier = await userExists(db, "florist@example.com");
  const other = await userExists(db, "other@example.com");

  await actAs(db, supplier);
  const { token } = (await db.query<{ token: string }>(`insert into supplier_cards (content) values ('{"name":"Petal"}') returning token`)).rows[0]!;
  expect(token).toMatch(/^[0-9a-f]{32}$/);
  await expect(db.query("update supplier_cards set token = 'mine'")).rejects.toThrow();

  await actAs(db, other);
  expect((await db.query("select * from supplier_cards")).rows).toEqual([]);
  expect((await db.query(`update supplier_cards set content = '{}'`)).affectedRows).toBe(0);
  expect((await db.query("delete from supplier_cards")).affectedRows).toBe(0);
  await expect(db.query("insert into supplier_cards (owner, content) values ($1, '{}')", [supplier])).rejects.toThrow();

  await actAs(db, null);
  await expect(db.query("select * from supplier_cards")).rejects.toThrow();
  expect((await db.query("select read_supplier_card($1) as card", [token])).rows).toEqual([{ card: { name: "Petal" } }]);
});
