// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";
import { safeFileName } from "./files";

vi.setConfig({ testTimeout: 30_000 });

test("a planner's files are theirs alone, and only sit under their own records", async () => {
  const db = await everyMigration();
  // Supabase has these already; the harness's `storage` is only a sketch of it.
  await db.exec("alter table storage.objects enable row level security; grant usage on schema storage to authenticated, anon; grant select, insert, delete on storage.objects to authenticated, anon;");
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  const add = (name: string) => db.query("insert into storage.objects (bucket_id, name) values ('planner-files', $1)", [name]);
  const seen = async () => (await db.query("select name from storage.objects")).rows.length;

  await actAs(db, planner);
  const client = crypto.randomUUID();
  await db.query("insert into planner_clients (id, owner, content) values ($1, $2, '{}')", [client, planner]);
  await add(`${planner}/${client}/contract.pdf`);
  await expect(add(`${planner}/${crypto.randomUUID()}/loose.pdf`)).rejects.toThrow(/row-level security/);
  await expect(add(`${planner}/${client}/deeper/x.pdf`)).rejects.toThrow(/row-level security/);
  expect(await seen()).toBe(1);

  await actAs(db, stranger);
  expect(await seen()).toBe(0);
  await expect(add(`${planner}/${client}/theirs.pdf`)).rejects.toThrow(/row-level security/);
  await db.query("delete from storage.objects");

  // Nobody signed in: another bucket's rule refuses them outright.
  await actAs(db, null);
  await expect(seen()).rejects.toThrow(/permission denied/);

  await actAs(db, planner);
  expect(await seen()).toBe(1);
  for (let i = 1; i < 100; i += 1) await add(`${planner}/${client}/${i}.pdf`);
  await expect(add(`${planner}/${client}/one-too-many.pdf`)).rejects.toThrow(/row-level security/);
  await db.query("delete from storage.objects where name like '%contract.pdf'");
  expect(await seen()).toBe(99);
  await db.close();
});

test("a file name is made safe for storage", () => {
  expect(safeFileName("../Zoë & Kim (signed).pdf")).toBe("_._Zoe & Kim (signed).pdf");
  expect(safeFileName(`${"a".repeat(200)}.pdf`)).toHaveLength(120);
});
