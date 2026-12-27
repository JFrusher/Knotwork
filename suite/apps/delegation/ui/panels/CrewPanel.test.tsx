// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({}) }));

const ask = vi.fn(async (_question: { body: string }) => false);
vi.mock("@/components/ui/Confirm", () => ({ useConfirm: () => ask }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useSupplierLinks } = await import("@/lib/suppliers/links");
const { useHelperLinks } = await import("@/lib/helpers/links");
const { CrewPanel } = await import("./CrewPanel");

const crew = () => useKnotworkStore.getState().raw["crew"] as { teams: { name: string }[]; people: { name: string }[] };

beforeEach(() => {
  useKnotworkStore.setState({
    status: "ready",
    weddingId: "w1",
    raw: {},
  });
  useKnotworkStore.getState().setSlice("crew", {
    teams: [{ id: "team-photo", name: "Vane Photography" }],
    people: [{ id: "per-ines", name: "Ines", teamId: null }],
  });
  useSupplierLinks.setState({ links: [{ teamId: "team-photo" } as never] });
  useHelperLinks.setState({ links: [{ personId: "per-ines" } as never] });
  ask.mockClear();
  render(<CrewPanel />);
});
afterEach(() => cleanup());

test.each([
  ["Remove Vane Photography. Its people and jobs stay.", () => crew().teams],
  ["Remove Ines", () => crew().people],
])("%s asks first when a link has been sent", async (title, left) => {
  await act(async () => fireEvent.click(screen.getByTitle(title)));
  expect(ask.mock.calls[0]![0].body).toContain("link sent to them stops working");
  expect(left()).toHaveLength(1);
  ask.mockResolvedValueOnce(true);
  await act(async () => fireEvent.click(screen.getByTitle(title)));
  expect(left()).toHaveLength(0);
});

test("asks while the links have not been read yet", async () => {
  act(() => useSupplierLinks.setState({ links: undefined }));
  await act(async () => fireEvent.click(screen.getByTitle("Remove Vane Photography. Its people and jobs stay.")));
  expect(ask).toHaveBeenCalledOnce();
  expect(crew().teams).toHaveLength(1);
});

test("a supplier's arrival time is set on their card, whoever added them", () => {
  const box = screen.getByLabelText("Arrives") as HTMLInputElement;
  expect(box.value).toBe("");
  const type = (value: string) => act(() => {
    fireEvent.change(box, { target: { value } });
    fireEvent.blur(box);
  });
  type("1.30am +1");
  expect(crew().teams[0]).toMatchObject({ arrivalMin: 1530 });
  expect(box.value).toBe("01:30 +1");
  type("soon");
  expect(box.getAttribute("aria-invalid")).toBe("true");
  expect(crew().teams[0]).toMatchObject({ arrivalMin: 1530 });
  type("");
  expect(crew().teams[0]).toMatchObject({ arrivalMin: null });
});
