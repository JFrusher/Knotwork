// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";
import { brandSchema, NEW_BRAND } from "./brand";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

let db: PGlite;
beforeEach(async () => {
  db = await everyMigration();
});
afterEach(async () => {
  await db.close();
});

const read = async (wedding: string) => (await db.query<{ brand: unknown }>("select wedding_brand($1) as brand", [wedding])).rows[0]!.brand;

test("a planner's brand is read by the people on their weddings and by nobody else", async () => {
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await actAs(db, planner);
  const wedding = (await db.query<{ create_wedding: string }>("select create_wedding('planner')")).rows[0]!.create_wedding;
  await db.query("insert into planner_brands (owner, content) values ($1, '{\"name\":\"Rowan Lane\"}')", [planner]);
  expect(await read(wedding)).toEqual({ name: "Rowan Lane" });

  await actAs(db, stranger);
  expect(await read(wedding)).toBeNull();
  expect((await db.query("select * from planner_brands")).rows).toEqual([]);
  await db.query("update planner_brands set content = '{}'");
  await expect(db.query("insert into planner_brands (owner, content) values ($1, '{}')", [planner])).rejects.toThrow(/row-level security|duplicate/);

  await actAs(db, planner);
  expect(await read(wedding)).toEqual({ name: "Rowan Lane" });
});

test("a logo is a small PNG and nothing else", () => {
  const ok = { ...NEW_BRAND, name: "Rowan Lane" };
  expect(brandSchema.safeParse({ ...ok, logo: "data:image/png;base64,aGk=" }).success).toBe(true);
  for (const logo of ["https://example.com/a.png", "data:image/svg+xml;base64,aGk=", `data:image/png;base64,${"a".repeat(50_000)}`]) {
    expect(brandSchema.safeParse({ ...ok, logo }).success).toBe(false);
  }
});
