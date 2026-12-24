// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, test, vi } from "vitest";

// Each picture finishes only when a test says so, so it can look while one is still going.
const reading = vi.hoisted(() => [] as Array<(logo: string) => void>);
vi.mock("@/lib/brand/brand", async (original) => ({
  ...(await original<object>()),
  readBrand: async () => ({ account: "a", brand: { name: "Rowan Lane", contact: "", website: "", colour: "#d4af37", logo: "" } }),
  logoFrom: () => new Promise<string>((done) => reading.push(done)),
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

test("a first picture that finishes late neither frees Save nor replaces the second", async () => {
  reading.length = 0;
  render(<BrandPanel open onClose={() => {}} />);
  const picker = await screen.findByLabelText("Logo (optional)");
  for (const name of ["first.png", "second.png"]) fireEvent.change(picker, { target: { files: [new File([""], name)] } });
  await act(async () => reading[0]!("data:image/png;base64,first"));
  expect(disabled("Save")).toBe(true);
  expect(screen.queryByRole("button", { name: "Remove logo" })).toBeNull();
  await act(async () => reading[1]!("data:image/png;base64,second"));
  expect(disabled("Save")).toBe(false);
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
