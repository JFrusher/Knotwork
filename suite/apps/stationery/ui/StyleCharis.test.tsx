// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import type { Style } from "@/lib/style/style";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useCharis } = await import("@/components/charis/useCharis");
const { StyleCharis } = await import("./StyleCharis");

const STYLE: Style = { colours: "navy", lettering: "bold", layout: "script" };
const OFFER = '[[style:{"colours":"sage","lettering":"elegant","layout":"modern","why":"Soft greens for June."}]]';

afterEach(() => {
  cleanup();
  useCharis.setState({ available: false, turns: [], status: "idle" });
});

function wedding() {
  const raw = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}

test("is not there without her", () => {
  wedding();
  render(<StyleCharis style={STYLE} tryOn={() => {}} />);
  expect(screen.queryByRole("region")).toBeNull();
});

test("asks about the style on show, saved or not, and leaves her panel shut", () => {
  wedding();
  const ask = vi.fn().mockResolvedValue(undefined);
  useCharis.setState({ available: true, ask });
  render(<StyleCharis style={STYLE} tryOn={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Surprise us" }));
  expect(ask).toHaveBeenCalledWith("Surprise us", expect.objectContaining({ style: STYLE }), expect.anything(), "our style", { skill: "style", inPlace: true });
  // Nothing is written by asking.
  expect(useKnotworkStore.getState().doc.style).toEqual({});
});

test("a style she offered is tried on, not saved", () => {
  wedding();
  useCharis.setState({
    available: true,
    turns: [
      { id: 1, role: "user", text: "softer", skill: "style" },
      { id: 2, role: "assistant", text: `Here is one. ${OFFER}`, skill: "style" },
    ],
  });
  const tryOn = vi.fn();
  render(<StyleCharis style={STYLE} tryOn={tryOn} />);
  act(() => void fireEvent.click(screen.getByRole("button", { name: /Sage, elegant lettering/ })));
  expect(tryOn).toHaveBeenCalledWith({ colours: "sage", lettering: "elegant", layout: "modern" });
  expect(screen.getByRole("status").textContent).not.toContain("[[");
});
