// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ToolUndo } from "./ToolUndo";

vi.mock("next/navigation", () => ({ usePathname: () => "/guests" }));

afterEach(cleanup);

it("takes Ctrl+Z from a tick box, not from a text field or a dialog", () => {
  const undo = vi.fn();
  useKnotworkStore.setState({ undo });
  const { container } = render(
    <>
      <ToolUndo />
      <input type="checkbox" />
      <input type="text" />
      <dialog open>
        <button type="button">Cancel</button>
      </dialog>
    </>,
  );
  const press = (selector: string) => fireEvent.keyDown(container.querySelector(selector)!, { key: "z", ctrlKey: true });
  press('input[type="text"]');
  press("dialog button");
  expect(undo).not.toHaveBeenCalled();
  press('input[type="checkbox"]');
  expect(undo).toHaveBeenCalledOnce();
});
