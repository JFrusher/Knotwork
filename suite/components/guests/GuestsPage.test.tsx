// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { migrate } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { newGuest } from "@/lib/model/factories";
import { placesIn } from "@/lib/guests/places";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { ThankYous } = await import("./ThankYous");
const { AddGuestDialog } = await import("./AddGuestDialog");
const { draftPlace } = await import("./PlaceFields");

afterEach(cleanup);

test("the first Yes brings up the thank-yous", () => {
  const put = (rsvpStatus: "pending" | "confirmed") => {
    const raw = { guests: { g1: newGuest({ id: "g1", firstName: "Ada", rsvpStatus }) } };
    useKnotworkStore.setState({ raw, doc: migrate(raw) });
  };
  put("pending");
  render(<ThankYous />);
  act(() => put("confirmed"));
  expect(screen.getByText(/0 of 1 thanked/)).toBeTruthy();
});

test("a guest whose family has gone is not added, and the box says so and keeps their name", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  const onAdd = vi.fn(() => {
    throw new Error("That group or family is gone.");
  });
  render(<AddGuestDialog open onClose={() => {}} sides={[]} tables={[]} places={[]} onAdd={onAdd} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("First name"), "Ada");
  await user.click(screen.getByRole("button", { name: "Add and next" }));
  expect(screen.getByRole("alert").textContent).toContain("Not added. That group or family is gone.");
  expect(screen.getByLabelText<HTMLInputElement>("First name").value).toBe("Ada");
});

test("a new subgroup or family starts in the group its guests are in, and in none when they are in none", () => {
  const places = placesIn({
    groups: { a: { id: "a", name: "A first" }, w: { id: "w", name: "Work" } },
    subgroups: { s: { id: "s", name: "Analysts", parentGroupId: "w" } },
    families: { f: { id: "f", name: "Okafor", parentGroupId: "w", parentSubgroupId: "s" } },
  }, {});
  expect(draftPlace("subgroup", "s", places).inside).toBe("w");
  expect(draftPlace("subgroup", "", places).inside).toBe("");
  expect(draftPlace("family", "f", places).inside).toBe("s");
});
