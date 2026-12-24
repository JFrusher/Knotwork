// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000 });

test("a planner's address book is theirs alone", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await actAs(db, planner);
  await db.query("insert into planner_suppliers (owner, name) values ($1, 'Petal & Stem')", [planner]);

  await actAs(db, stranger);
  expect((await db.query("select * from planner_suppliers")).rows).toEqual([]);
  await db.query("delete from planner_suppliers");
  await expect(db.query("insert into planner_suppliers (owner, name) values ($1, 'x')", [planner])).rejects.toThrow(/row-level security/);

  await actAs(db, planner);
  expect((await db.query("select name from planner_suppliers")).rows).toEqual([{ name: "Petal & Stem" }]);
  await db.close();
});
