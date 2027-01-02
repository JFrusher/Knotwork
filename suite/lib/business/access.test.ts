import { beforeEach, describe, expect, it, vi } from "vitest";

const currentUser = vi.fn();
const switchedOn = vi.fn();
let rows: { kind: string }[] = [];
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/lib/switches", () => ({ switchedOn }));
vi.mock("@/lib/accounts/serverClient", () => ({
  currentUser,
  serverClient: async () => ({ from: () => ({ select: () => ({ eq: async () => ({ data: rows, error: null }) }) }) }),
}));

const { businessKinds, isBusiness } = await import("./access");

beforeEach(() => {
  currentUser.mockResolvedValue({ id: "u1", email: "venue@example.com" });
  switchedOn.mockResolvedValue(true);
  rows = [{ kind: "venue" }];
});

describe("businessKinds", () => {
  it("is null for nobody signed in, so the screen asks them to", async () => {
    currentUser.mockResolvedValue(null);
    expect(await businessKinds()).toBeNull();
  });

  it("gives the account's kinds", async () => {
    expect(await businessKinds()).toEqual(["venue"]);
  });

  it("is not found without the switch", async () => {
    switchedOn.mockResolvedValue(false);
    await expect(businessKinds()).rejects.toThrow("not found");
  });

  it("is not found for an account with no kind, such as a couple's", async () => {
    rows = [];
    await expect(businessKinds()).rejects.toThrow("not found");
  });
});

describe("isBusiness", () => {
  it("is not found for an account of another kind", async () => {
    await expect(isBusiness("supplier")).rejects.toThrow("not found");
    expect(await isBusiness("venue")).toBe(true);
  });

  it("is false for nobody signed in", async () => {
    currentUser.mockResolvedValue(null);
    expect(await isBusiness("supplier")).toBe(false);
  });
});
