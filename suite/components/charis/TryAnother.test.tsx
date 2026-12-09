import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { ActionCard } = await import("./ActionCard");

afterEach(cleanup);

test("Try another cycles the emphasis, re-plans, and saves nothing", async () => {
  const raw = {
    ...emptyKnotwork(),
    guests: Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`g${i}`, { id: `g${i}`, firstName: `G${i}`, rsvpStatus: "confirmed" }])),
    seating: { tables: { t1: { id: "t1", label: "T1", capacity: 4 } } },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<ActionCard id="seat-unseated" />);
  expect(screen.getByText(/Planned for: Families together/)).toBeTruthy();
  const next = async () => act(async () => fireEvent.click(screen.getByRole("button", { name: "Try another" })));
  await next();
  expect(screen.getByText(/Planned for: Sides mixed/)).toBeTruthy();
  await next();
  expect(screen.getByText(/Planned for: Tables evenly filled/)).toBeTruthy();
  await next();
  expect(screen.getByText(/Planned for: Families together/)).toBeTruthy();
  expect(useKnotworkStore.getState().raw["seatingBrief"]).toEqual({});
  expect(useKnotworkStore.getState().past).toHaveLength(0);
});
