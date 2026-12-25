// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let db: PGlite;
beforeAll(async () => {
  db = await everyMigration();
});

const rows = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

async function join(wedding: string, by: string, who: string, role: "planner" | "assistant") {
  await actAs(db, by);
  const [{ token }] = await rows<{ token: string }>("select token from public.create_invite($1, null, $2)", [wedding, role]);
  await actAs(db, who);
  await rows("select * from public.accept_invite($1)", [token]);
}

test("removing a member is refused to anyone remove_member does not name", async () => {
  const pat = await userExists(db, "pat@planners.example");
  const ash = await userExists(db, "ash@planners.example");
  const eve = await userExists(db, "eve@example.com");
  await actAs(db, pat);
  const [{ id: wedding }] = await rows<{ id: string }>("select public.create_wedding('planner') as id");
  await join(wedding, pat, ash, "assistant");

  await actAs(db, eve);
  for (const target of [pat, ash]) {
    await expect(rows("select public.remove_member($1, $2)", [wedding, target])).rejects.toThrow("only the couple");
  }
  await db.exec("reset role;");
  expect(await rows("select 1 from public.wedding_members where wedding_id = $1", [wedding])).toHaveLength(2);
});
