// @vitest-environment node
import { expect, test } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

test("strangers see only a published page, can enquire, and read nothing back", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  await actAs(db, planner);
  await db.query(`insert into public.planner_brands (owner, content) values ('${planner}', '{"name":"Rowan Lane"}')`);
  await db.query(`insert into public.planner_pages (owner, slug, content) values ('${planner}', 'rowan-lane', '{"about":"Hello"}')`);

  const read = async () => (await db.query<{ page: { brand: { name: string } } | null }>("select public.read_planner_page('rowan-lane') as page")).rows[0]!.page;
  // Only the server sends one: the public key would skip its rate limit and fill the inbox.
  const enquire = async () => (await db.exec("set role service_role"), await db.query<{ ok: boolean }>("select public.send_enquiry('rowan-lane', 'Gus', '2027-06-12', '', 'gus@example.com', '') as ok")).rows[0]!.ok;

  await actAs(db, null);
  await expect(db.query("select public.send_enquiry('rowan-lane', 'Gus', '', '', 'x', '')")).rejects.toThrow(/permission denied/);
  expect(await read()).toBeNull();
  expect(await enquire()).toBe(false);

  await actAs(db, planner);
  await db.query("update public.planner_pages set published = true");
  await actAs(db, null);
  await expect(db.query("select public.send_enquiry('rowan-lane', 'Gus', '', '', 'x', '')")).rejects.toThrow(/permission denied/);
  expect((await read())?.brand.name).toBe("Rowan Lane");
  expect(await enquire()).toBe(true);
  await actAs(db, null);
  await expect(db.query("select * from public.planner_enquiries")).rejects.toThrow(/permission denied/);

  await actAs(db, await userExists(db, "stranger@example.com"));
  expect((await db.query("select * from public.planner_enquiries")).rows).toEqual([]);
  await actAs(db, planner);
  expect((await db.query("select names from public.planner_enquiries")).rows).toEqual([{ names: "Gus" }]);
});
