// @vitest-environment node
import { expect, test, vi } from "vitest";
import { everyMigration } from "./database";

vi.setConfig({ testTimeout: 30_000 });

test("every table has row-level security, so a new one is closed until a policy opens it", async () => {
  const db = await everyMigration();
  const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
    "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')",
  );
  expect(rows.length).toBeGreaterThan(10);
  expect(rows.filter((table) => !table.relrowsecurity).map((table) => table.relname)).toEqual([]);
  await db.close();
});
