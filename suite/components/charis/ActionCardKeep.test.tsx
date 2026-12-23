import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { ActionCard } = await import("./ActionCard");

afterEach(cleanup);

test("Save to To send follows Undo and Redo, so the same messages are never queued twice", async () => {
  const raw = { ...emptyKnotwork(), guests: { g1: { id: "g1", firstName: "Ana", lastName: "Lee", rsvpStatus: "pending" } } };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<ActionCard id="chase-list" steer={{ draft: "Hi {name}, will you come? {couple}" }} />);
  const save = () => screen.getByRole("button", { name: /To send/ }) as HTMLButtonElement;

  await screen.findByRole("button", { name: /To send/ });
  await act(async () => fireEvent.click(save()));
  expect(save().textContent).toMatch(/In To send/);
  expect(save().disabled).toBe(true);

  await act(async () => useKnotworkStore.getState().undo());
  expect(save().textContent).toMatch(/Save to To send/);

  await act(async () => useKnotworkStore.getState().redo());
  expect(save().disabled).toBe(true);
});
