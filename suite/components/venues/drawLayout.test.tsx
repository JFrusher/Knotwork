// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuestRoom } from "@/components/share/GuestRoom";
import { venuePageSchema } from "@/lib/venues/page";
import { drawLayout } from "./useVenuePage";

const door = { id: "d1", spaceId: "s1", wallIndex: 0, position: 0.5, type: "door", widthUnits: 90, swingInward: true, swingSide: "left" };
const opening = { ...door, id: "d2", wallIndex: 2, type: "opening", widthUnits: 120 };

describe("a venue's room", () => {
  it("shows the doors and openings it was drawn with", () => {
    const page = venuePageSchema.parse({
      name: "The Barn",
      maxGuests: null,
      stock: [],
      layouts: [{ name: "Dinner", room: {
        tables: { t1: { id: "t1", type: "round", x: 200, y: 200, capacity: 8, label: "Table 1" } },
        room: { spaces: [{ id: "s1", shape: "rect", x: 0, y: 0, width: 600, height: 400 }] },
        wallElements: { d1: door, d2: opening, gone: null },
      } }],
    });
    const { container } = render(<GuestRoom snapshot={drawLayout(page.layouts[0]!.room)} highlight={null} />);

    expect(container.querySelectorAll('[data-wall="door"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-wall="opening"]')).toHaveLength(1);
  });

  it("keeps a door that opens outward inside the picture", () => {
    const page = venuePageSchema.parse({
      name: "The Barn",
      maxGuests: null,
      stock: [],
      layouts: [{ name: "Dinner", room: {
        tables: { t1: { id: "t1", type: "round", x: 200, y: 200, capacity: 8, label: "Table 1" } },
        room: { spaces: [{ id: "s1", shape: "rect", x: 0, y: 0, width: 600, height: 400 }] },
        wallElements: { d1: { ...door, widthUnits: 200, swingInward: false } },
        settings: { pixelsPerUnit: 0.7 },
      } }],
    });
    const { container } = render(<GuestRoom snapshot={drawLayout(page.layouts[0]!.room)} highlight={null} />);

    // The leaf reaches 200 x 0.7 = 140px above the wall at y 0.
    expect(Number(container.querySelector("svg")!.getAttribute("viewBox")!.split(" ")[1])).toBeLessThanOrEqual(-140);
  });
});
