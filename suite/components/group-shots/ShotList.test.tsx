// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useHelperLinks } = await import("@/lib/helpers/links");
const { readCast, readSeating, readShots } = await import("@/lib/model/slices");
const { ShotList } = await import("./ShotList");

afterEach(() => cleanup());

test("a photo ticked on a helper's link says who ticked it", () => {
  const doc = migrate({
    ...emptyKnotwork(),
    shots: { sections: [{ id: "s", name: "Family", shots: [{ id: "shot-1", label: "Parents", members: [] }] }] },
    crew: { people: [{ id: "p1", name: "Jo Baker" }] },
  });
  useKnotworkStore.setState({ doc });
  useHelperLinks.setState({ ticks: { "shot-1": "p1" } });
  render(
    <ShotList shots={readShots(doc)} cast={readCast(doc)} guests={{}} seating={readSeating(doc)} event={doc.event} selectedId={null} onSelect={() => {}} onChange={() => {}} />,
  );
  expect(screen.getByText("✓ Ticked done on the day by Jo Baker")).toBeTruthy();
});
