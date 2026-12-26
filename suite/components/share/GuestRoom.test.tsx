import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { GuestRoom } from "./GuestRoom";

afterEach(cleanup);

test("a cabaret table is drawn as a half circle, as Seating draws it", () => {
  const table = { id: "t", label: "Table 1", x: 200, y: 200, type: "cabaret", capacity: 6, rotation: 0 };
  const { container } = render(<GuestRoom snapshot={{ tables: [table], room: null }} highlight={null} />);
  expect(container.querySelector("path[d*=' 0 0 1 ']")).not.toBeNull();
  expect(container.querySelector("g g rect")).toBeNull();
});
