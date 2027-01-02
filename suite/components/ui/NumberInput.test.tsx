// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { NumberInput } from "./NumberInput";

afterEach(cleanup);

it("saves nothing when a field is only passed through, even off its step", () => {
  const onCommit = vi.fn();
  render(<NumberInput label="Width" value={14.8} step={0.5} className="" onCommit={onCommit} />);
  const field = screen.getByRole("spinbutton", { name: "Width" });
  fireEvent.blur(field);
  expect(onCommit).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: "15.2" } });
  fireEvent.blur(field);
  expect(onCommit).toHaveBeenCalledWith(15);
});
