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

const ask = (wedding: string) => db.query("select ask_signoff($1, 'timeline')", [wedding]);
const approve = (wedding: string, item = "timeline") => db.query("select approve_signoff($1, $2, 'abc')", [wedding, item]);
const rows = async () => (await db.query<{ approved_by: string | null }>("select approved_by from wedding_signoffs")).rows;

test("only the planner asks, only the couple say yes, and nobody writes the table", async () => {
  const planner = await userExists(db, "planner@example.com");
  const partner = await userExists(db, "partner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await actAs(db, planner);
  const wedding = (await db.query<{ create_wedding: string }>("select create_wedding('planner')")).rows[0]!.create_wedding;
  await db.exec("reset role;");
  await db.query("insert into wedding_members (user_id, wedding_id, role) values ($1, $2, 'partner')", [partner, wedding]);

  await actAs(db, partner);
  await expect(ask(wedding)).rejects.toThrow(/Only the planner/);
  await expect(approve(wedding)).rejects.toThrow(/Nobody has asked/);

  await actAs(db, planner);
  await ask(wedding);
  await expect(approve(wedding)).rejects.toThrow(/Only the couple/);
  await expect(db.query("update wedding_signoffs set approved_by = $1", [planner])).rejects.toThrow(/permission denied/);

  await actAs(db, stranger);
  expect(await rows()).toEqual([]);
  await expect(approve(wedding)).rejects.toThrow(/Only the couple/);

  await actAs(db, partner);
  await approve(wedding);
  await actAs(db, planner);
  await ask(wedding);
  expect(await rows()).toEqual([{ approved_by: partner }]);
});

test("a yes keeps the name on the account that gave it, not its email address", async () => {
  const planner = await userExists(db, "planner@example.com");
  const partner = await userExists(db, "partner@example.com");
  await db.query("update auth.users set raw_user_meta_data = $1 where id = $2", [{ full_name: "Ada Example" }, partner]);
  await actAs(db, planner);
  const wedding = (await db.query<{ create_wedding: string }>("select create_wedding('planner')")).rows[0]!.create_wedding;
  await db.exec("reset role;");
  await db.query("insert into wedding_members (user_id, wedding_id, role) values ($1, $2, 'partner')", [partner, wedding]);
  await actAs(db, planner);
  await ask(wedding);
  await actAs(db, partner);
  await approve(wedding);
  expect((await db.query("select approved_name from wedding_signoffs")).rows).toEqual([{ approved_name: "Ada Example" }]);
});
