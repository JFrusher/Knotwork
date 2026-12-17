import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { Shows, StayHere } = await import("./Show");

afterEach(cleanup);

function wedding(chairs: Array<string | null> = ["a", null, "b"], capacity = 4) {
  const raw = {
    ...emptyKnotwork(),
    guests: {
      a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", assignedTableId: "t1", dietary: "vegan", dietaryRaw: "vegan, no honey" },
      b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed", assignedTableId: "t1" },
      c: { id: "c", firstName: "Cal", rsvpStatus: "confirmed" },
    },
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity, assignedGuestIds: chairs } } },
    crew: {
      teams: [
        { id: "s1", name: "Example Flowers", tag: "florist", phone: "07700 900123", email: "flowers@example.test", cost: 500 },
        { id: "s2", name: "No Details Ltd", tag: "dj", cost: 300 },
      ],
      people: [{ id: "p1", name: "Dee" }],
      jobs: [],
    },
    boxes: {
      boxes: [
        {
          id: "b1", number: 3, name: "Rings", blockId: null, personIds: ["p1"], notes: "",
          items: [{ id: "i1", label: "The rings", quantity: 1, packed: true }, { id: "i2", label: "The vows", quantity: 1, packed: false }],
        },
      ],
    },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}

const ids = { G1: "a", G3: "c", S1: "s1", S2: "s2", P1: "p1" };

test("a box shows where it goes, who brings it and what is packed", () => {
  wedding();
  render(<Shows text="[[show:box:3]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("Rings")).toBeTruthy();
  expect(screen.getByText("Not for the day")).toBeTruthy();
  expect(screen.getByText(/Brought by Dee · 1 of 2 packed/)).toBeTruthy();
  expect(screen.getByText("The vows")).toBeTruthy();
});

test("a dietary need lists who has it and where they sit, never what they wrote about themselves", () => {
  wedding();
  render(<Shows text="[[show:diet:vegan]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("1 guest")).toBeTruthy();
  expect(screen.getByText("Ann")).toBeTruthy();
  expect(screen.queryByText(/no honey/)).toBeNull();
  expect(screen.getByText("Table 1")).toBeTruthy();
});

test("a helper with nothing to do is told so, and a ceremony with no walk shows nothing", () => {
  wedding();
  render(<Shows text="[[show:helper:P1]] [[show:ceremony]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("Dee")).toBeTruthy();
  expect(screen.getByText("Nothing on their list for the day.")).toBeTruthy();
  expect(screen.queryByText("The walk")).toBeNull();
});

test("a seat shows the guest's table, which chair is theirs, and who is beside them", () => {
  wedding();
  render(<Shows text="[[show:seat:G1]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("Table 1, chair 1 of 4")).toBeTruthy();
  expect(screen.getByText("With Bea")).toBeTruthy();
});

test("a card links out to the planner, except where the reader must stay put", () => {
  wedding();
  render(<Shows text="[[show:seat:G1]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByLabelText("Open")).toBeTruthy();
  cleanup();
  render(
    <StayHere.Provider value>
      <Shows text="[[show:seat:G1]]" ids={ids} onGo={() => {}} />
    </StayHere.Provider>,
  );
  expect(screen.getByText("Table 1, chair 1 of 4")).toBeTruthy();
  expect(screen.queryByLabelText("Open")).toBeNull();
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

test("a seat on a big table with gaps is drawn on its own chair, all sixteen chairs shown", () => {
  wedding([...Array<null>(14).fill(null), "a", "b"], 16);
  const { container } = render(<Shows text="[[show:seat:G1]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("Table 1, chair 15 of 16")).toBeTruthy();
  // The table top, fifteen other chairs, and the guest's own chair as two rings.
  expect(container.querySelectorAll("svg circle")).toHaveLength(1 + 15 + 2);
  // Only the chair beside them is filled: one dark chair, not the first few.
  expect(container.querySelectorAll('svg circle[fill="#1C1917"]')).toHaveLength(1);
});

test("a guest with no table is said to have none", () => {
  wedding();
  render(<Shows text="[[show:seat:G3]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("Not seated yet.")).toBeTruthy();
});

test("a supplier shows their details with ways to ring, text, email and copy", async () => {
  wedding();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  render(<Shows text="[[show:supplier:S1]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("07700 900123")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Call Example Flowers" }).getAttribute("href")).toBe("tel:07700900123");
  expect(screen.getByRole("link", { name: "Text Example Flowers" }).getAttribute("href")).toBe("sms:07700900123");
  expect(screen.getByRole("link", { name: "Email Example Flowers" }).getAttribute("href")).toBe("mailto:flowers@example.test");
  fireEvent.click(screen.getByRole("button", { name: "Copy phone" }));
  await waitFor(() => expect(screen.getByText("Copied")).toBeTruthy());
  expect(writeText).toHaveBeenCalledWith("07700 900123");
});

test("a copy the phone refuses says so", async () => {
  wedding();
  Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
  render(<Shows text="[[show:supplier:S1]]" ids={ids} onGo={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Copy email" }));
  await waitFor(() => expect(screen.getByText("Couldn’t copy")).toBeTruthy());
});

test("a supplier with no number or email says so and offers no call", () => {
  wedding();
  render(<Shows text="[[show:supplier:S2]]" ids={ids} onGo={() => {}} />);
  expect(screen.getByText("No number or email kept for them yet.")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /Call/ })).toBeNull();
});

test("a code the wedding no longer has draws nothing", () => {
  wedding();
  render(<Shows text="[[show:supplier:S9]]" ids={ids} onGo={() => {}} />);
  expect(screen.queryByRole("link")).toBeNull();
});
