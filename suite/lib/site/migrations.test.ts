// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

let db: PGlite;
let alice: string;
beforeEach(async () => {
  db = await everyMigration();
  alice = await userExists(db, "alice@example.com");
});
afterEach(async () => {
  await db.close();
});

/** A wedding of Alice's, or of `who`, on `date` ("" for none). Leaves the session as them. */
async function weddingOn(date: string, who = alice): Promise<string> {
  await actAs(db, who);
  const { rows } = await db.query<{ create_wedding: string }>("select create_wedding('partner')");
  const wedding = rows[0]!.create_wedding;
  await db.query("select * from save_wedding_document($1, $2, 0)", [wedding, JSON.stringify({ event: { date } })]);
  return wedding;
}
const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const publish = (wedding: string, sealed: string, { key = "key-1", photo = [null, null, null] as Array<string | null>, refresh = null as string | null } = {}) =>
  db.query<{ token: string }>("select * from publish_site_link($1, $2, $3, 'iv', 'fp', $4, $5, $6, $7)", [wedding, key, sealed, ...photo, refresh]);
const page = async (token: string) => (await db.query("select * from read_site_link($1)", [token])).rows;
const photoOf = async (token: string) => (await db.query("select * from read_site_photo($1)", [token])).rows;

test("a guest reads the sealed page and photo by token, and nothing else", async () => {
  const wedding = await weddingOn(day(30));
  const { token } = (await publish(wedding, "sealed", { photo: ["p1", "sealed-photo", "piv"] })).rows[0]!;
  await actAs(db, null);
  expect(await page(token)).toEqual([{ ciphertext: "sealed", iv: "iv", has_photo: true }]);
  expect(await photoOf(token)).toEqual([{ ciphertext: "sealed-photo", iv: "piv" }]);
  expect(await page("0".repeat(32))).toEqual([]);
  await expect(db.query("select * from site_links")).rejects.toThrow(/permission denied/);
  await expect(publish(wedding, "x")).rejects.toThrow(/permission denied/);
  await expect(db.query("select take_down_site_link($1)", [wedding])).rejects.toThrow(/permission denied/);
  await expect(db.query("select sweep_site_links()")).rejects.toThrow(/permission denied/);
});

test("publishing again keeps the link, and keeps the photo when only its id is sent", async () => {
  const wedding = await weddingOn(day(30));
  const { token } = (await publish(wedding, "one", { photo: ["p1", "sealed-photo", "piv"] })).rows[0]!;
  expect((await publish(wedding, "two", { photo: ["p1", null, null] })).rows[0]!.token).toBe(token);
  expect(await page(token)).toMatchObject([{ ciphertext: "two", has_photo: true }]);
  expect(await photoOf(token)).toMatchObject([{ ciphertext: "sealed-photo" }]);

  await expect(publish(wedding, "three", { photo: ["p2", null, null] })).rejects.toThrow(/that photo is not here/);
  await expect(publish(wedding, "three", { photo: ["p2", "bytes", null] })).rejects.toThrow(/check constraint/);
  await publish(wedding, "four");
  expect(await page(token)).toMatchObject([{ ciphertext: "four", has_photo: false }]);
  expect(await photoOf(token)).toEqual([]);
});

test("another key changes nothing, and nobody outside the wedding can read, publish or take it down", async () => {
  const wedding = await weddingOn(day(30));
  const { token } = (await publish(wedding, "one")).rows[0]!;
  expect((await publish(wedding, "two", { key: "key-2" })).rows).toEqual([]);

  await actAs(db, await userExists(db, "mallory@example.com"));
  expect((await db.query("select token from site_links")).rows).toEqual([]);
  await expect(publish(wedding, "mallory")).rejects.toThrow(/not a member/);
  await expect(db.query("select take_down_site_link($1)", [wedding])).rejects.toThrow(/not a member/);
  await expect(db.query("update site_links set ciphertext = 'x'")).rejects.toThrow(/permission denied/);
  expect(await page(token)).toMatchObject([{ ciphertext: "one" }]);
});

test("taking it down removes the page and the photo", async () => {
  const wedding = await weddingOn(day(30));
  const { token } = (await publish(wedding, "one", { photo: ["p1", "sealed-photo", "piv"] })).rows[0]!;
  await db.query("select take_down_site_link($1)", [wedding]);
  expect(await page(token)).toEqual([]);
  expect((await db.query("select * from site_links")).rows).toEqual([]);
});

test("a refresh updates the site that is out, and never brings back one taken down", async () => {
  const wedding = await weddingOn(day(30));
  const { token } = (await publish(wedding, "one")).rows[0]!;
  expect((await publish(wedding, "two", { refresh: token })).rows).toMatchObject([{ token }]);
  await db.query("select take_down_site_link($1)", [wedding]);
  expect((await publish(wedding, "three", { refresh: token })).rows).toEqual([]);
  // Published again since: the old token's refresh leaves the new site alone.
  const { token: next } = (await publish(wedding, "four")).rows[0]!;
  expect((await publish(wedding, "five", { refresh: token })).rows).toEqual([]);
  expect(await page(next)).toMatchObject([{ ciphertext: "four" }]);
});

test("a site outlasts the reply links by a month, then stops and is swept", async () => {
  const wedding = await weddingOn(day(-10));
  const { token } = (await publish(wedding, "one", { photo: ["p1", "sealed-photo", "piv"] })).rows[0]!;
  expect(await page(token)).toHaveLength(1);
  await db.exec("reset role");
  expect((await db.query("select sweep_site_links() as n")).rows).toEqual([{ n: 0 }]);

  await actAs(db, alice);
  await db.query("select * from save_wedding_document($1, $2, 1)", [wedding, JSON.stringify({ event: { date: day(-40) } })]);
  expect(await page(token)).toEqual([]);
  expect(await photoOf(token)).toEqual([]);
  await db.exec("reset role");
  expect((await db.query("select sweep_site_links() as n")).rows).toEqual([{ n: 1 }]);
});

test("with no date, or one that is no day at all, it stays", async () => {
  const bob = await userExists(db, "bob@example.com");
  for (const [date, who] of [["", alice], ["2020-02-31", bob]] as const) {
    const { token } = (await publish(await weddingOn(date, who), "one")).rows[0]!;
    expect(await page(token)).toHaveLength(1);
  }
});
