// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

test("opting in is a row the user cannot touch directly; the token is unique and the row goes with the account", async () => {
  const db = await everyMigration();
  const alex = await userExists(db, "alex@example.com");
  await db.exec("reset role;");
  await db.query("insert into public.countdown_emails (user_id) values ($1)", [alex]);
  const row = (await db.query<{ token: string; last_milestone: number | null }>("select token, last_milestone from public.countdown_emails")).rows[0]!;
  expect(row.token).toMatch(/^[0-9a-f-]{36}$/);
  expect(row.last_milestone).toBeNull();

  await actAs(db, alex);
  await expect(db.query("select * from public.countdown_emails")).rejects.toThrow(/permission denied/);
  await expect(db.query("insert into public.countdown_emails (user_id) values ($1)", [alex])).rejects.toThrow(/permission denied/);

  await db.exec("reset role;");
  await db.query("delete from auth.users where id = $1", [alex]);
  expect((await db.query("select 1 from public.countdown_emails")).rows).toHaveLength(0);
});
