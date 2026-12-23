// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { migrate } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { newGuest } from "@/lib/model/factories";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { FirstQuestions } = await import("./FirstQuestions");

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const ids = ["Ada", "Bo", "Cy"];
const put = (moved: string[] = []) => {
  const raw = {
    guests: Object.fromEntries(ids.map((id) => [id, newGuest({ id, firstName: id, groupId: moved.includes(id) ? "h" : "g" })])),
    seating: { groups: { g: { id: "g", name: "Work" }, h: { id: "h", name: "Uni" } }, tables: { t: { id: "t", capacity: 1 } } },
  };
  useKnotworkStore.setState({ raw, doc: migrate(raw), status: "ready" });
};

test("someone ticked and then moved elsewhere is not put back", async () => {
  put();
  render(<FirstQuestions about="seating" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Choose people" }));
  await user.click(screen.getByLabelText("Ada"));
  act(() => put(["Ada"]));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Keep these together" }).disabled).toBe(true);
});

test("a question waved away in another tab stays waved away", async () => {
  put();
  render(<FirstQuestions about="seating" />);
  localStorage.setItem("knotwork.questions.device", JSON.stringify(["household:lee"]));
  await userEvent.setup().click(screen.getByRole("button", { name: "Any mix is fine" }));
  expect(JSON.parse(localStorage.getItem("knotwork.questions.device")!)).toEqual(["household:lee", "subgroup:g"]);
});
