import { randomBytes } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { resetCache } from "@/lib/env";
import { mime, open, seal } from "./mail";

afterEach(() => {
  vi.unstubAllEnvs();
  resetCache();
});

test("a sealed token opens with the same key, and is refused if tampered with", () => {
  vi.stubEnv("MAIL_TOKEN_KEY", randomBytes(32).toString("base64"));
  resetCache();
  const sealed = seal("refresh-token");
  expect(sealed).not.toContain("refresh-token");
  expect(open(sealed)).toBe("refresh-token");
  const [iv, tag, body] = sealed.split(".");
  const flipped = Buffer.from(body!, "base64url");
  flipped[0] = flipped[0]! ^ 1;
  expect(() => open([iv, tag, flipped.toString("base64url")].join("."))).toThrow();
});

test("a newline in the subject cannot add a header", () => {
  const text = mime({ from: "a@example.com", to: "b@example.com", subject: "Hi\r\nBcc: evil@example.com", body: "Hello" });
  const headers = text.split("\r\n\r\n")[0]!;
  expect(headers).not.toContain("Bcc:");
  expect(headers).toContain("Subject: =?UTF-8?B?");
});
