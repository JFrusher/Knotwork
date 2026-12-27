import { expect, test } from "./people";

test("a couple can invite a planner, who then has their wedding", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  const invite = await us.call("POST", "/api/accounts/invite", { weddingId: us.weddingId, role: "planner" });
  await planner.call("POST", `/api/accounts/invite/${invite.token}`);
  const { weddings } = await planner.call("GET", "/api/accounts/weddings");
  expect(weddings.map((w: { weddingId: string }) => w.weddingId)).toContain(us.weddingId);
});
