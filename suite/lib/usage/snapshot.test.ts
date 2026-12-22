// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { expect, test, vi } from "vitest";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const migration = (name: string) => readFileSync(join(process.cwd(), "..", "supabase", "migrations", name), "utf8");

async function database(): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec("create role anon; create role authenticated; create role service_role;");
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email varchar(255) not null);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  for (const name of [
    "20260830000001_suite_sync.sql",
    "20260902000001_accounts.sql",
    "20260903000001_wedding_documents.sql",
    "20260928000001_roles.sql",
    "20260928000002_guest_link.sql",
    "20261007000002_helper_links.sql",
    "20261214084022_feedback.sql",
    "20261221000001_usage_counts.sql",
  ]) {
    await db.exec(migration(name));
  }
  return db;
}

test("a snapshot keeps counts and a random ref, never the guests' words", async () => {
  const db = await database();
  const user = crypto.randomUUID();
  const wedding = crypto.randomUUID();
  await db.query("insert into auth.users values ($1, 'a@example.com')", [user]);
  await db.query("insert into account_weddings (id) values ($1)", [wedding]);
  await db.query("insert into wedding_members (user_id, wedding_id) values ($1, $2)", [user, wedding]);
  const document = {
    event: { date: "2026-02-31" },
    guests: { g1: { name: "SECRET NAME", assignedTableId: "t1" }, g2: { name: "SECRET TWO" } },
    seating: { tables: { t1: { capacity: 8 } } },
    timeline: { blocks: [{ title: "SECRET NOTE" }] },
    tools: { shown: ["seating", "timeline"] },
    stationery: { cards: 1 },
  };
  await db.query("insert into wedding_documents (wedding_id, document, version) values ($1, $2, 1)", [wedding, document]);
  await db.query("insert into feedback (user_id, rating, topic) values ($1, 2, 'problem')", [user]);

  await db.exec("select snapshot_usage()");
  await db.exec("select snapshot_usage()");

  const { rows } = await db.query<Record<string, unknown>>("select * from usage_daily");
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    guests: 2, seated: 1, tables: 1, timeline_blocks: 1, tools_on: 2, stationery_started: true,
    feedback: 1, problems: 1, guest_link: false, helper_links: 0, days_to_wedding: null,
  });
  expect(JSON.stringify(rows)).not.toContain("SECRET");
  expect(JSON.stringify(rows)).not.toContain(wedding);
});

test("a wedding with no document still gets a row of zeros", async () => {
  const db = await database();
  await db.query("insert into account_weddings (id) values ($1)", [crypto.randomUUID()]);
  await db.exec("select snapshot_usage()");
  const { rows } = await db.query("select guests, tools_on from usage_daily");
  expect(rows).toEqual([{ guests: 0, tools_on: null }]);
});

test("signed-in users cannot read or run any of it", async () => {
  const db = await database();
  await db.exec("set role authenticated");
  await expect(db.query("select * from usage_daily")).rejects.toThrow();
  await expect(db.query("select snapshot_usage()")).rejects.toThrow();
});
