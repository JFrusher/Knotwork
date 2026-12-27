import { expect, test } from "vitest";
import { z } from "zod";
import { check } from "./check";

const schema = z.object({ contact: z.string().min(1, "Leave an email or a phone number.") });

test("a sentence of ours is shown as it is, and zod's own complaint says which field", () => {
  expect(check(schema, { contact: "" })).toEqual({ ok: false, error: "Leave an email or a phone number." });
  expect(check(schema, {})).toMatchObject({ ok: false, error: expect.stringMatching(/^contact: /) });
});
