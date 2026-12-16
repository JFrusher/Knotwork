import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { answerText, Charis, newEdit } from "./Charis";
import { bubbleAt } from "./PointLayer";
import { useCharis } from "./useCharis";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useCharis.setState(useCharis.getInitialState());
});

it("restores the draft when leaving history and stops navigating after a new conversation", () => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  useCharis.setState({
    open: true,
    docked: true,
    turns: [{ id: 1, role: "user", text: "Earlier question" }],
  });
  render(createElement(Charis));
  const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Ask Charis" });
  const up = () => {
    box.setSelectionRange(0, 0);
    fireEvent.keyDown(box, { key: "ArrowUp" });
    expect(box.value).toBe("Earlier question");
  };
  const down = () => {
    box.setSelectionRange(box.value.length, box.value.length);
    return fireEvent.keyDown(box, { key: "ArrowDown" });
  };

  fireEvent.change(box, { target: { value: "Unsent draft" } });
  up();
  down();
  expect(box.value).toBe("Unsent draft");

  up();
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(down()).toBe(true); // The textarea gets its usual arrow key behavior.
  expect(box.value).toBe("Earlier question");

  act(() => useCharis.setState({ turns: [{ id: 2, role: "user", text: "New question" }] }));
  box.setSelectionRange(0, 0);
  fireEvent.keyDown(box, { key: "ArrowUp" });
  expect(box.value).toBe("New question");
});

it("tells a new edit from an undo, with the undo history full and quick repeats folded", () => {
  const older = { at: 1 };
  const latest = { at: 2 };
  expect(newEdit(older, latest)).toBe(true); // a new entry, though the history is no longer
  expect(newEdit(latest, { ...latest, at: 3 })).toBe(true); // a quick repeat, folded into the last entry
  expect(newEdit(latest, older)).toBe(false); // undo
  expect(newEdit(latest, latest)).toBe(false); // nothing new
  expect(newEdit(undefined, latest)).toBe(true);
  expect(newEdit(latest, undefined)).toBe(false); // undone to the start
});

it("puts the point bubble where it fits, and on the screen when it fits nowhere", () => {
  const screen = { width: 1000, height: 600 };
  expect(bubbleAt({ left: 100, top: 50, bottom: 100 }, screen)).toEqual({ left: 100, top: 108 });
  expect(bubbleAt({ left: 100, top: 450, bottom: 500 }, screen)).toEqual({ left: 100, bottom: 158 });
  // A table from 80 to 400: no room below or above.
  expect(bubbleAt({ left: 100, top: 80, bottom: 400 }, screen)).toEqual({ left: 100, top: 8, maxHeight: 584, overflowY: "auto" });
});

it("takes her tags out of an answer but keeps a double bracket she wrote as words", () => {
  const turn = { id: 1, role: "assistant" as const, text: "Use [[ to open the list. Then pay.\n[[action:add-tasks|Pay the florist|2027-02-01]]\n[[next:What is next?]]" };
  expect(answerText(turn)).toBe("Use [[ to open the list. Then pay.");
});
