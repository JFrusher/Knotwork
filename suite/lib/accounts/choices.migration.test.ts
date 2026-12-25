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

async function join(wedding: string, by: string, who: string, role: "partner" | "planner") {
  await actAs(db, by);
  const [{ token }] = await rows<{ token: string }>("select token from public.create_invite($1, null, $2)", [wedding, role]);
  await actAs(db, who);
  await rows("select * from public.accept_invite($1)", [token]);
}

async function newWedding(by: string, role: "partner" | "planner") {
  await actAs(db, by);
  return (await rows<{ id: string }>("select public.create_wedding($1) as id", [role]))[0]!.id;
}

const LINKS = ["wedding_shares", "supplier_links", "helper_links", "rsvp_links", "site_links"] as const;

async function publishEveryLink(wedding: string) {
  await db.exec("reset role;");
  const extra = { wedding_shares: {}, supplier_links: { team_id: "s1" }, helper_links: { person_id: "p1" }, rsvp_links: { link_id: "l1" }, site_links: {} };
  for (const table of LINKS) {
    const row = { wedding_id: wedding, token: `old-${table}-${wedding}`, share_key: "k", ciphertext: "c", iv: "i", fingerprint: "f", ...extra[table] };
    const columns = Object.keys(row);
    await rows(`insert into public.${table} (${columns.join()}) values (${columns.map((_, i) => `$${i + 1}`).join()})`, Object.values(row));
  }
}

const tokens = async (wedding: string) => {
  await db.exec("reset role;");
  const all = await Promise.all(LINKS.map((t) => rows<{ token: string; share_key: string }>(`select token, share_key from public.${t} where wedding_id = $1`, [wedding])));
  return all.flat();
};

test("removing someone with new links renews every private link and keeps its key", async () => {
  const alice = await userExists(db, "alice@example.com");
  const pat = await userExists(db, "pat@planners.example");
  const wedding = await newWedding(alice, "partner");
  await join(wedding, alice, pat, "planner");
  await publishEveryLink(wedding);
  const before = await tokens(wedding);

  await actAs(db, alice);
  await rows("select public.remove_member_and_renew_links($1, $2)", [wedding, pat]);

  const after = await tokens(wedding);
  expect(after).toHaveLength(LINKS.length);
  for (const [i, link] of after.entries()) {
    expect(link.token).toMatch(/^[0-9a-f]{32}$/);
    expect(link.token).not.toBe(before[i]!.token);
    expect(link.share_key).toBe("k");
  }
});

test("someone who may not remove a person cannot renew the wedding's links", async () => {
  const bo = await userExists(db, "bo@example.com");
  const sam = await userExists(db, "sam@planners.example");
  const wedding = await newWedding(bo, "partner");
  await join(wedding, bo, sam, "planner");
  await publishEveryLink(wedding);
  const before = await tokens(wedding);

  await actAs(db, sam);
  await expect(rows("select public.remove_member_and_renew_links($1, $2)", [wedding, bo])).rejects.toThrow();
  await actAs(db, await userExists(db, "eve@example.com"));
  await expect(rows("select public.remove_member_and_renew_links($1, $2)", [wedding, sam])).rejects.toThrow("only the couple");
  expect(await tokens(wedding)).toEqual(before);
});

test("a planner invites the first of the couple, not the second", async () => {
  const kim = await userExists(db, "kim@planners.example");
  const lee = await userExists(db, "lee@example.com");
  const wedding = await newWedding(kim, "planner");
  await join(wedding, kim, lee, "partner");

  await actAs(db, kim);
  await expect(rows("select * from public.create_invite($1, null, 'partner')", [wedding])).rejects.toThrow("they invite their partner");
  await actAs(db, lee);
  expect(await rows("select * from public.create_invite($1, null, 'partner')", [wedding])).toHaveLength(1);
});
