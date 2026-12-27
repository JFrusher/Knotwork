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

test("only the server counts, only the owner reads, and nobody is recorded", async () => {
  const venue = await userExists(db, "barn@example.com");
  const other = await userExists(db, "other@example.com");
  await actAs(db, venue);
  const page = (await db.query<{ token: string }>(`insert into venue_pages (content) values ('{"name":"The Barn"}') returning token`)).rows[0]!.token;
  const card = (await db.query<{ token: string }>(`insert into supplier_cards (content) values ('{"name":"Petal"}') returning token`)).rows[0]!.token;
  await expect(db.query("select count_partner('venue', $1, false, null)", [page])).rejects.toThrow(/permission denied/);
  await expect(db.query("insert into partner_counts (owner, page, day) values ($1, 'venue', current_date)", [venue])).rejects.toThrow(/permission denied/);

  await db.exec("reset role");
  const count = (kind: string, token: string, used: boolean, viewer: string | null = null) => db.query("select count_partner($1, $2, $3, $4)", [kind, token, used, viewer]);
  await count("venue", page, false);
  await count("venue", page, false, other);
  await count("venue", page, true);
  await count("card", card, false);
  // Their own look, a token of the other kind, and a hidden page count for nothing.
  await count("venue", page, false, venue);
  await count("card", page, false);
  await db.query("update venue_pages set hidden = true");
  await count("venue", page, false);

  await actAs(db, venue);
  expect((await db.query("select page, opened, used from partner_counts order by page")).rows).toEqual([
    { page: "card", opened: 1, used: 0 },
    { page: "venue", opened: 2, used: 1 },
  ]);
  await actAs(db, other);
  expect((await db.query("select * from partner_counts")).rows).toEqual([]);
});
