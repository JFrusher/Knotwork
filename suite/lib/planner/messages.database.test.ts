// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000 });

test("a planner's saved messages are theirs alone", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  const keep = (owner: string) => db.query("insert into planner_messages (owner, content) values ($1, '{}')", [owner]);
  const seen = async () => (await db.query("select owner from planner_messages")).rows.length;

  await actAs(db, planner);
  await keep(planner);
  await actAs(db, stranger);
  expect(await seen()).toBe(0);
  await expect(keep(planner)).rejects.toThrow(/row-level security/);
  await actAs(db, null);
  await expect(seen()).rejects.toThrow(/permission denied/);
  await db.close();
});
