// @vitest-environment node
import { expect, test } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

test("the planner asks, one of the couple answers, and nobody swaps places", async () => {
  const db = await everyMigration();
  const planner = await userExists(db, "planner@example.com");
  const partner = await userExists(db, "partner@example.com");
  const stranger = await userExists(db, "stranger@example.com");
  await db.exec(`insert into public.account_weddings (id) values ('44444444-4444-4444-8444-444444444444');
    insert into public.wedding_members (wedding_id, user_id, role) values
      ('44444444-4444-4444-8444-444444444444', '${planner}', 'planner'),
      ('44444444-4444-4444-8444-444444444444', '${partner}', 'partner')`);
  const ask = "insert into public.wedding_questions (wedding_id, question) values ('44444444-4444-4444-8444-444444444444', 'Song?') returning id";

  await actAs(db, partner);
  await expect(db.query(ask)).rejects.toThrow(/row-level security/);

  await actAs(db, planner);
  const { id } = (await db.query<{ id: string }>(ask)).rows[0]!;
  await expect(db.query("select public.answer_question($1, 'Mine')", [id])).rejects.toThrow("Only the couple");
  await expect(db.query("update public.wedding_questions set answer = 'Mine'")).rejects.toThrow(/permission denied/);

  await actAs(db, stranger);
  expect((await db.query("select * from public.wedding_questions")).rows).toEqual([]);
  await expect(db.query("select public.answer_question($1, 'Mine')", [id])).rejects.toThrow("Only the couple");

  await actAs(db, partner);
  await db.query("select public.answer_question($1, 'At Last')", [id]);
  expect((await db.query("select answer from public.wedding_questions")).rows).toEqual([{ answer: "At Last" }]);

  await actAs(db, planner);
  const offer = `insert into public.wedding_questions (wedding_id, question, options)
    values ('44444444-4444-4444-8444-444444444444', 'Florist?', '[{"label":"Meadow Co","price":820}]') returning id`;
  const florist = (await db.query<{ id: string }>(offer)).rows[0]!.id;
  await actAs(db, partner);
  await expect(db.query("select public.answer_question($1, 'Other')", [florist])).rejects.toThrow("only with what is offered");
  await db.query("select public.answer_question($1, 'Meadow Co')", [florist]);
});
