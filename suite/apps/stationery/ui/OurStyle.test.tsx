// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import type { Style } from "@/lib/style/style";

// The picture needs a real screen; the browser test draws it.
vi.mock("./StyleScene", () => ({ SCENES: { invite: { title: "Invitation" } }, familyOf: () => "", StyleScene: () => null }));
vi.mock("../export/styleSheet", () => ({ styleSheet: () => Promise.reject(new Error("No ink.")) }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { OurStyle } = await import("./OurStyle");

const saved = () => useKnotworkStore.getState().doc.style;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const chosen = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed") === "true";

function Window() {
  const [picks, setPicks] = useState<Partial<Style>>({});
  return <OurStyle picks={picks} setPicks={setPicks} />;
}

beforeEach(() => {
  const raw = { ...emptyKnotwork(), style: { colours: "navy", lettering: "bold", layout: "script" } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [], saveError: null });
  render(<Window />);
});
afterEach(cleanup);

test("a style changed on another device meanwhile is not written back by saving something else", () => {
  act(() => useKnotworkStore.getState().setSlice("style", { colours: "burgundy", lettering: "bold", layout: "script" }, { silent: true }));
  expect(chosen("Burgundy")).toBe(true);
  press("Elegant");
  press("Use as our style");
  expect(saved()).toEqual({ colours: "burgundy", lettering: "elegant", layout: "script" });
});

test("undo takes back the save, keeps what was picked since, and does not lose the keyboard's place", () => {
  press("Sage");
  press("Use as our style");
  press("Elegant");
  press("Undo");
  expect(saved()).toEqual({ colours: "navy", lettering: "bold", layout: "script" });
  expect([chosen("Navy and silver"), chosen("Elegant")]).toEqual([true, true]);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Use as our style" }));
});

test("a save this device refused is said here, not only behind the window", () => {
  press("Sage");
  press("Use as our style");
  act(() => useKnotworkStore.setState({ saveError: "The disk is full." }));
  expect(screen.getByRole("status").textContent).toBe("Not saved on this device. The disk is full.");
});

test("a sheet that cannot be made says so, even while a save has failed", async () => {
  act(() => useKnotworkStore.setState({ saveError: "The disk is full." }));
  press("Download a sheet for suppliers (PDF)");
  expect((await screen.findByRole("alert")).textContent).toContain("No ink.");
});
