// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, test, vi } from "vitest";

vi.mock("@/lib/brand/brand", async (original) => ({
  ...(await original<object>()),
  readBrand: async () => ({ account: "a", brand: { name: "Rowan Lane", contact: "", website: "", colour: "#d4af37", logo: "" } }),
  // Never finishes, so the test can look while it is still going.
  logoFrom: () => new Promise<string>(() => {}),
}));
const { BrandPanel } = await import("./BrandPanel");

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const disabled = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name }).disabled;

test("Save waits for the picture to be read", async () => {
  render(<BrandPanel open onClose={() => {}} />);
  fireEvent.change(await screen.findByLabelText("Logo (optional)"), { target: { files: [new File([""], "logo.png")] } });
  expect(disabled("Save")).toBe(true);
});

test("the panel stays put while saving, and says when the save failed", async () => {
  const reply = Promise.withResolvers<Response>();
  const fetch = vi.fn((_: string, __: RequestInit) => reply.promise);
  vi.stubGlobal("fetch", fetch);
  render(<BrandPanel open onClose={() => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  expect(disabled("Close")).toBe(true);
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toMatchObject({ account: "a", brand: { name: "Rowan Lane" } });
  reply.resolve(Response.json({ error: "Not this time." }, { status: 500 }));
  expect((await screen.findByRole("alert")).textContent).toBe("Not this time.");
  expect(disabled("Close")).toBe(false);
});
