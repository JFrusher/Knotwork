import { afterEach, describe, expect, it, vi } from "vitest";
import { resetCache } from "./env";
import { switchedOn } from "./switches";

const evaluate = vi.hoisted(() => vi.fn());
vi.mock("@vercel/flags-core", () => ({ flagsClient: { evaluate } }));

afterEach(() => {
  vi.unstubAllEnvs();
  evaluate.mockReset();
  resetCache();
});

describe("switchedOn", () => {
  it("is off away from Vercel, without asking", async () => {
    vi.stubEnv("VERCEL", "");
    expect(await switchedOn("switch-check", { email: "tester@example.com" })).toBe(false);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it("is on away from Vercel when SWITCHES_ON names it, which is how tests reach new screens", async () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("SWITCHES_ON", "business,tables");
    expect(await switchedOn("business", null)).toBe(true);
    expect(await switchedOn("switch-check", null)).toBe(false);
  });

  it("asks for the signed-in email and answers with the switch", async () => {
    vi.stubEnv("VERCEL", "1");
    evaluate.mockResolvedValue({ value: true });
    expect(await switchedOn("switch-check", { email: "Tester@Example.com" })).toBe(true);
    expect(evaluate).toHaveBeenCalledWith("switch-check", undefined, { user: { email: "tester@example.com" } });
  });

  it("says so when the switch cannot be read", async () => {
    vi.stubEnv("VERCEL", "1");
    evaluate.mockResolvedValue({ value: undefined, errorMessage: "Definition not found" });
    await expect(switchedOn("switch-check", null)).rejects.toThrow("Definition not found");
  });
});

describe("a rollout by wedding", () => {
  it("sends the wedding's id to be bucketed on, beside the email", async () => {
    vi.stubEnv("VERCEL", "1");
    evaluate.mockResolvedValue({ value: false });
    await switchedOn("seating", null, "wed-1");
    expect(evaluate).toHaveBeenCalledWith("seating", undefined, { user: {}, wedding: { id: "wed-1" } });
  });
});
