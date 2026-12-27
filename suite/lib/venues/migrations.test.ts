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

const publish = () =>
  db.query<{ token: string }>(`insert into venue_pages (content) values ('{"name":"The Barn"}') returning token`);

test("only its owner can see or change a venue page, and anyone with the link can read it", async () => {
  const venue = await userExists(db, "venue@example.com");
  const other = await userExists(db, "other@example.com");

  await actAs(db, venue);
  const { token } = (await publish()).rows[0]!;
  expect(token).toMatch(/^[0-9a-f]{32}$/);

  await actAs(db, other);
  expect((await db.query("select * from venue_pages")).rows).toEqual([]);
  expect((await db.query(`update venue_pages set content = '{}'`)).affectedRows).toBe(0);
  expect((await db.query("delete from venue_pages")).affectedRows).toBe(0);
  await expect(db.query("insert into venue_pages (owner, content) values ($1, '{}')", [venue])).rejects.toThrow();

  await actAs(db, null);
  await expect(db.query("select * from venue_pages")).rejects.toThrow();
  expect((await db.query("select read_venue_page($1) as page", [token])).rows).toEqual([{ page: { name: "The Barn" } }]);
  expect((await db.query("select read_venue_page('nothing') as page")).rows).toEqual([{ page: null }]);
});

test("the token cannot be chosen or changed", async () => {
  await actAs(db, await userExists(db, "venue@example.com"));
  await expect(db.query("insert into venue_pages (token, content) values ('mine', '{}')")).rejects.toThrow();
  await publish();
  await expect(db.query("update venue_pages set token = 'mine'")).rejects.toThrow();
});

test("a hidden page is not shown to anyone with the link, and comes back on the same one", async () => {
  const venue = await userExists(db, "venue@example.com");
  await actAs(db, venue);
  const { token } = (await publish()).rows[0]!;
  const read = async () => {
    await actAs(db, null);
    const page = (await db.query<{ page: unknown }>("select read_venue_page($1) as page", [token])).rows[0]!.page;
    await actAs(db, venue);
    return page;
  };

  await db.query("update venue_pages set hidden = true");
  expect(await read()).toBeNull();
  await db.query("update venue_pages set hidden = false");
  expect(await read()).toEqual({ name: "The Barn" });
});
