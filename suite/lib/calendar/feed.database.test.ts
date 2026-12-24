// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";
import { feedFile, feedSchema, feedTokenSchema } from "./feed";

vi.setConfig({ testTimeout: 30_000 });

test("a calendar link gives its planner's dates and nothing private, to whoever holds it, until removed", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await actAs(db, planner);
  const wedding = (await db.query<{ create_wedding: string }>("select create_wedding('planner')")).rows[0]!.create_wedding;
  await db.exec("reset role;");
  await db.query(
    `insert into wedding_documents (wedding_id, document) values ($1, '{"event":{"coupleNames":"Alex & Sam","date":"2027-05-01"}}')
     on conflict (wedding_id) do update set document = excluded.document`,
    [wedding],
  );
  await actAs(db, planner);
  const client = {
    name: "Jo & Kim",
    stage: "enquiry",
    date: "2027-06-02",
    contact: "secret contact",
    notes: "secret note",
    deposit: { amount: 4321, due: "2027-01-03", paid: false },
    balance: { amount: 0, due: "2027-02-03", paid: false },
    commission: 0,
    todos: [{ id: "t1", text: "Ring the venue", due: "2027-01-04", done: false }],
  };
  // Written straight to the table, past the app's checks: left out, and the rest still arrive.
  const broken = { name: "Broken", stage: "lost?", date: "", deposit: { amount: "x", due: "2027-03-01", paid: "x" }, balance: 1, todos: "x" };
  await db.query("insert into planner_clients (owner, content) values ($1, $2)", [planner, JSON.stringify(client)]);
  await db.query("insert into planner_clients (owner, content) values ($1, $2)", [planner, JSON.stringify(broken)]);
  // The same to-do in a second record is its own event.
  await db.query("insert into planner_clients (owner, content) values ($1, $2)", [
    planner,
    JSON.stringify({ ...client, name: "Copy", date: "", deposit: { amount: 0, due: "", paid: false } }),
  ]);
  await expect(db.query("insert into planner_calendar (owner, token) values ($1, 'guessable')", [planner])).rejects.toThrow(/permission denied/);
  await db.query("insert into planner_calendar (owner) values ($1)", [planner]);
  const token = (await db.query<{ token: string }>("select token from planner_calendar")).rows[0]!.token;
  expect(feedTokenSchema.safeParse(token).success).toBe(true);

  await actAs(db, stranger);
  expect((await db.query("select * from planner_calendar")).rows).toEqual([]);

  await actAs(db, null);
  const feed = async (t: string) => (await db.query<{ f: unknown }>("select planner_calendar_feed($1) as f", [t])).rows[0]!.f;
  const events = feedSchema.parse(await feed(token));
  // Sorted: two records' to-dos on one day come in their random ids' order.
  expect(events.map((e) => [e.day, e.text]).sort()).toEqual([
    ["2027-01-03", "Deposit due: Jo & Kim"],
    ["2027-01-04", "Ring the venue (Copy)"],
    ["2027-01-04", "Ring the venue (Jo & Kim)"],
    ["2027-05-01", "Wedding: Alex & Sam"],
    ["2027-06-02", "Enquiry: Jo & Kim"],
  ]);
  // A date nobody checks on the way in: it is left out, and the rest still arrive.
  expect(feedSchema.parse([{ id: "x", day: "2027-02-30", text: "No such day" }, ...events])).toEqual(events);
  expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  expect(JSON.stringify(events)).not.toMatch(/secret|4321/);
  expect(feedFile(events, new Date("2026-12-24T12:00:00Z"))).toContain("DTSTART;VALUE=DATE:20270501\r\nSUMMARY:Wedding: Alex & Sam");
  expect(await feed("0".repeat(64))).toBeNull();

  await actAs(db, planner);
  await db.query("delete from planner_calendar");
  await actAs(db, null);
  expect(await feed(token)).toBeNull();
  await db.close();
});
