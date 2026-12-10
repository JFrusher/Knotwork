// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { migrate } = await import("@jfrusher/knotwork");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { PartnerNudge } = await import("./PartnerNudge");

const person = (role: string, userId: string) => ({ userId, email: `${userId}@x.test`, role, joinedAt: "2026-10-01" });
const guests = (n: number) => ({ guests: Object.fromEntries(Array.from({ length: n }, (_, i) => [`g${i}`, { id: `g${i}`, firstName: `G${i}` }])) });

function open(guestCount: number, people: unknown[]) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ people })));
  const raw = { event: { coupleNames: "A & B" }, ...guests(guestCount) };
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", raw, doc: migrate(raw) });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a kept wedding with ten guests and one of the couple is offered the invite", async () => {
  open(10, [person("partner", "a")]);
  render(<PartnerNudge />);
  expect(await screen.findByRole("link", { name: "Invite your partner" })).toBeTruthy();
});

test("nothing shows under ten guests", async () => {
  open(9, [person("partner", "a")]);
  render(<PartnerNudge />);
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByRole("link", { name: "Invite your partner" })).toBeNull();
});

test("nothing shows once both of the couple are on it", async () => {
  open(10, [person("partner", "a"), person("partner", "b")]);
  render(<PartnerNudge />);
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByRole("link", { name: "Invite your partner" })).toBeNull();
});
