// @vitest-environment node
import { expect, test, vi } from "vitest";
import { actAs, everyMigration, userExists } from "@/lib/testing/database";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

test("a message is claimed for sending once; nobody signed in can touch the claims", async () => {
  const db = await everyMigration();
  const alex = await userExists(db, "alex@example.com");
  await actAs(db, alex);
  const wedding = (await db.query<{ create_wedding: string }>("select public.create_wedding()")).rows[0]!.create_wedding;
  await expect(db.query("select * from public.mail_sends")).rejects.toThrow(/permission denied/);

  await db.exec("reset role;");
  const claim = () => db.query("insert into public.mail_sends (wedding_id, message_id, sent_by) values ($1, 'm1', $2)", [wedding, alex]);
  await claim();
  await expect(claim()).rejects.toThrow(/duplicate key/);
});
