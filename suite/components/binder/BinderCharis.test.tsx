import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useCharis } = await import("@/components/charis/useCharis");
const { BinderCharis, NO_SIGNAL, QUICK } = await import("./BinderCharis");

afterEach(() => {
  cleanup();
  useCharis.setState({ turns: [], status: "idle" });
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});

function wedding() {
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", assignedTableId: "t1" } },
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 4, assignedGuestIds: ["a"] } } },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}

test("a quick question asks as the Binder's own skill, from the page 'binder'", async () => {
  wedding();
  const ask = vi.fn().mockResolvedValue(undefined);
  useCharis.setState({ ask });
  render(<BinderCharis />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: QUICK[2]! })));
  expect(ask).toHaveBeenCalledWith(QUICK[2], expect.anything(), expect.anything(), "binder", { skill: "binder" });
});

test("what's on now and next is answered from the phone, with no question sent and no signal needed", async () => {
  wedding();
  const ask = vi.fn();
  useCharis.setState({ ask });
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  render(<BinderCharis />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: QUICK[0]! })));
  expect(ask).not.toHaveBeenCalled();
  expect(screen.queryByText(NO_SIGNAL)).toBeNull();
  expect(screen.getAllByText(/what's on now and next/i).length).toBeGreaterThan(0);
});

test("typing a question sends it, and an empty one cannot be sent", async () => {
  wedding();
  const ask = vi.fn().mockResolvedValue(undefined);
  useCharis.setState({ ask });
  render(<BinderCharis />);
  expect((screen.getByRole("button", { name: "Ask" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Ask Charis"), { target: { value: "Where is Ann sitting?" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask" })));
  expect(ask).toHaveBeenCalledWith("Where is Ann sitting?", expect.anything(), expect.anything(), "binder", { skill: "binder" });
});

test("with no signal she says so, and asks nothing", async () => {
  wedding();
  const ask = vi.fn();
  useCharis.setState({ ask });
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  render(<BinderCharis />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: QUICK[2]! })));
  expect(ask).not.toHaveBeenCalled();
  expect(screen.getAllByText(NO_SIGNAL).length).toBeGreaterThan(0);
});

test("her answer is a card for the guest's seat, and can be closed", async () => {
  wedding();
  const ask = vi.fn().mockResolvedValue(undefined);
  useCharis.setState({ ask });
  render(<BinderCharis />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: QUICK[2]! })));
  act(() =>
    useCharis.setState({
      turns: [
        { id: 1, role: "user", text: "Where is Ann sitting?" },
        { id: 2, role: "assistant", text: "Ann is at Table 1.\n[[show:seat:G1]]", names: { G1: "Ann" }, ids: { G1: "a" } },
      ],
    }),
  );
  expect(await screen.findByText("Table 1, chair 1 of 4")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close answer" }));
  expect(screen.queryByText("Table 1, chair 1 of 4")).toBeNull();
});

test("under her answer, a problem can be reported, with Charis already picked", async () => {
  wedding();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  useCharis.setState({ ask: vi.fn().mockResolvedValue(undefined) });
  render(<BinderCharis />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: QUICK[2]! })));
  act(() => useCharis.setState({ turns: [{ id: 1, role: "user", text: "Who should I ring?" }, { id: 2, role: "assistant", text: "I don't know." }] }));
  fireEvent.click(screen.getByRole("button", { name: "Not what you wanted? Tell us" }));
  expect(screen.getByRole("heading", { name: "What should Charis have done?" })).toBeTruthy();
  expect((screen.getByRole("radio", { name: "Charis" }) as HTMLInputElement).checked).toBe(true);
});
