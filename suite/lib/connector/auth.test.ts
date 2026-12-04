import { expect, it } from "vitest";
import { isAppToken } from "./auth";

const token = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;

it("takes only tokens our hook marked as an app's", () => {
  expect(isAppToken(token({ role: "connected_app", client_id: "c1" }))).toBe(true);
  expect(isAppToken(token({ role: "authenticated", client_id: "c1" }))).toBe(false);
  expect(isAppToken(token({ role: "authenticated" }))).toBe(false);
  expect(isAppToken(token({ role: "connected_app" }))).toBe(false);
});
