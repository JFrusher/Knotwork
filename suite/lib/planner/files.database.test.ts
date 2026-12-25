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
  const add = (name: string) => db.query("insert into storage.objects (bucket_id, name, owner_id) values ('planner-files', $1, auth.uid()::text)", [name]);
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

test("shared files are for everyone on that wedding and nobody else", async () => {
  const db = await everyMigration();
  await db.exec("alter table storage.objects enable row level security; grant usage on schema storage to authenticated, anon; grant select, insert, delete on storage.objects to authenticated, anon;");
  const couple = await userExists(db, "couple@example.com");
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  const wedding = crypto.randomUUID();
  await db.query("insert into account_weddings (id) values ($1)", [wedding]);
  await db.query("insert into wedding_members (wedding_id, user_id, role) values ($1, $2, 'partner'), ($1, $3, 'planner')", [wedding, couple, planner]);
  const add = (name: string) => db.query("insert into storage.objects (bucket_id, name, owner_id) values ('wedding-files', $1, auth.uid()::text)", [name]);
  const seen = async () => (await db.query("select name from storage.objects")).rows.length;

  await actAs(db, planner);
  await add(`${wedding}/contract.pdf`);
  await expect(add(`${wedding}/deeper/x.pdf`)).rejects.toThrow(/row-level security/);
  await expect(add(`not-a-wedding/x.pdf`)).rejects.toThrow(/row-level security/);

  await actAs(db, couple);
  expect(await seen()).toBe(1);
  await add(`${wedding}/mood board.pdf`);

  await actAs(db, stranger);
  expect(await seen()).toBe(0);
  await expect(add(`${wedding}/theirs.pdf`)).rejects.toThrow(/row-level security/);
  await db.query("delete from storage.objects");

  await actAs(db, couple);
  expect(await seen()).toBe(2);
  for (let i = 2; i < 100; i += 1) await add(`${wedding}/${i}.pdf`);
  await expect(add(`${wedding}/one-too-many.pdf`)).rejects.toThrow(/row-level security/);
  await db.query("delete from storage.objects where name like '%contract.pdf'");
  expect(await seen()).toBe(99);

  // A signed link's bytes land without the policies, up to two hours later.
  const land = (name: string) => db.query("insert into storage.objects (bucket_id, name, owner_id) values ('wedding-files', $1, $2)", [name, couple]);
  await db.exec("reset role");
  await land(`${wedding}/last.pdf`);
  await expect(land(`${wedding}/past the cap.pdf`)).rejects.toThrow(/row-level security/);
  await db.query("delete from storage.objects");
  await db.query("delete from wedding_members where user_id = $1", [couple]);
  await expect(land(`${wedding}/after leaving.pdf`)).rejects.toThrow(/row-level security/);
  await db.close();
});

test("a file name is made safe for storage", () => {
  expect(safeFileName("../Zoë & Kim (signed).pdf")).toBe("_._Zoe & Kim (signed).pdf");
  expect(safeFileName(`${"a".repeat(200)}.pdf`)).toHaveLength(120);
  expect(safeFileName(`x.${"a".repeat(119)}`)).toBe(`_${"a".repeat(119)}`);
});

test("a supplier's files sit under their record in the planner's own book", async () => {
  const db = await everyMigration();
  await db.exec("alter table storage.objects enable row level security; grant usage on schema storage to authenticated, anon; grant select, insert, delete on storage.objects to authenticated, anon;");
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  const add = (name: string) => db.query("insert into storage.objects (bucket_id, name, owner_id) values ('planner-files', $1, auth.uid()::text)", [name]);

  await actAs(db, planner);
  await db.query("insert into planner_suppliers (owner, name) values ($1, 'Petal & Stem')", [planner]);
  const { id } = (await db.query<{ id: string }>("select id from planner_suppliers")).rows[0]!;
  await add(`${planner}/${id}/prices.pdf`);

  await actAs(db, stranger);
  await expect(add(`${stranger}/${id}/theirs.pdf`)).rejects.toThrow(/row-level security/);
  await db.close();
});
