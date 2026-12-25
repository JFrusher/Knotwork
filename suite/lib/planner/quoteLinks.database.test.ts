// @vitest-environment node
import { expect, test } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

test("only the client's own tap accepts a quote, once, and as it was on screen", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await actAs(db, planner);
  const client = (await db.query<{ id: string }>(`insert into public.planner_clients (owner, content) values ('${planner}', '{}') returning id`)).rows[0]!.id;
  const bill = (await db.query<{ id: string }>(`insert into public.planner_bills (owner, client_id, content) values ('${planner}', '${client}', '{"kind":"quote","number":"2027-001"}') returning id`)).rows[0]!.id;
  const share = `insert into public.quote_links (bill_id, owner) values ('${bill}', '`;

  await actAs(db, stranger);
  await expect(db.query(`${share}${stranger}')`)).rejects.toThrow(/row-level security/);

  await actAs(db, planner);
  await db.query(`${share}${planner}')`);
  const { token } = (await db.query<{ token: string }>("select token from public.quote_links")).rows[0]!;
  await expect(db.query("update public.quote_links set accepted_name = 'Forged'")).rejects.toThrow(/permission denied/);

  await actAs(db, null);
  const accept = async (version: number) => (await db.query<{ ok: boolean }>("select public.accept_quote($1, ' Gus ', $2) as ok", [token, version])).rows[0]!.ok;
  expect(await accept(2)).toBe(false);
  // Past its "good until" date, the old price cannot be taken.
  await actAs(db, planner);
  await db.query(`update public.planner_bills set content = content || '{"due":"2001-01-01"}'`);
  await actAs(db, null);
  expect(await accept(1)).toBe(false);
  await actAs(db, planner);
  await db.query(`update public.planner_bills set content = content || '{"due":""}'`);
  await actAs(db, null);
  expect(await accept(1)).toBe(true);
  expect(await accept(1)).toBe(false);
  await expect(db.query("select * from public.quote_links")).rejects.toThrow(/permission denied/);

  // A later change, or an attempt to withdraw, leaves the record of what was accepted.
  await actAs(db, planner);
  await db.query(`update public.planner_bills set content = '{"kind":"quote","number":"9"}', version = 2`);
  await db.query("delete from public.quote_links");
  await actAs(db, null);
  const shown = (await db.query<{ content: { number: string }; accepted_name: string }>("select * from public.read_quote($1)", [token])).rows[0]!;
  expect([shown.content.number, shown.accepted_name]).toEqual(["2027-001", "Gus"]);
});
