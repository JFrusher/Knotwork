// @vitest-environment node
import { expect, test, vi } from "vitest";
import { everyMigration } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

test("a visit step adds one to today's total, and only the server may count or read", async () => {
  const db = await everyMigration();
  const count = (example: boolean) => db.query("select count_visit('/seating', true, $1)", [example]);
  await count(false);
  await count(false);
  await count(true);
  expect((await db.query("select step, phone, example, count from visit_counts order by example")).rows).toEqual([
    { step: "/seating", phone: true, example: false, count: 2 },
    { step: "/seating", phone: true, example: true, count: 1 },
  ]);
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await expect(count(false)).rejects.toThrow(/permission denied/);
    await expect(db.query("select * from visit_counts")).rejects.toThrow(/permission denied/);
    await db.exec("reset role");
  }
  await db.close();
});
