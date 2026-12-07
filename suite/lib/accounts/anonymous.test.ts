// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";

const auth = { getUser: vi.fn(), signInAnonymously: vi.fn() };
vi.mock("./browserClient", () => ({ browserClient: () => ({ auth }) }));
const { startWithoutSigningUp } = await import("./anonymous");

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("someone signed in already is told so, and no second account is made", async () => {
  auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
  await expect(startWithoutSigningUp(async () => true)).rejects.toThrow(/signed in already/);
  expect(auth.signInAnonymously).not.toHaveBeenCalled();
});

test("saying no makes nothing", async () => {
  auth.getUser.mockResolvedValue({ data: { user: null } });
  expect(await startWithoutSigningUp(async () => false)).toBe("cancelled");
  expect(auth.signInAnonymously).not.toHaveBeenCalled();
});

test("yes makes the account, then puts the wedding on it", async () => {
  auth.getUser.mockResolvedValue({ data: { user: null } });
  auth.signInAnonymously.mockResolvedValue({ error: null });
  const fetch = vi.fn().mockResolvedValue(Response.json({ weddingId: "w1" }));
  vi.stubGlobal("fetch", fetch);
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
  expect(await startWithoutSigningUp(async () => true)).toBe("started");
  expect(fetch).toHaveBeenCalledWith("/api/accounts/weddings", expect.objectContaining({ method: "POST" }));
  expect(reload).toHaveBeenCalled();
});

test("a refused sign-in stops before any wedding is made", async () => {
  auth.getUser.mockResolvedValue({ data: { user: null } });
  auth.signInAnonymously.mockResolvedValue({ error: { message: "Anonymous sign-ins are disabled" } });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(startWithoutSigningUp(async () => true)).rejects.toThrow(/disabled/);
  expect(fetch).not.toHaveBeenCalled();
});
