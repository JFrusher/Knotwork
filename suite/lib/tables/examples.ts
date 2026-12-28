import type { SetupItem, SetupItemKind } from "@/lib/model/types";
import { KINDS } from "./kinds";

/** A thing in a ready-made setup: its kind, and whatever differs from the usual. */
type Line = [SetupItemKind, Partial<Omit<SetupItem, "id" | "kind">>?];

interface Example {
  id: string;
  name: string;
  place: Line[];
  middle: Line[];
}

const DINNER: Line[] = [["plate"], ["fork"], ["knife"], ["napkin"], ["glass", { name: "Water glass" }], ["glass", { name: "Wine glass", x: 13, y: 32, width: 6, height: 6 }]];

/** Six places to start from. Every one can be changed or added to. */
export const EXAMPLES: Example[] = [
  { id: "simple", name: "Simple", place: [...DINNER, ["card"]], middle: [["flowers"], ["number"]] },
  {
    id: "formal",
    name: "Formal",
    place: [
      ...DINNER,
      ["fork", { name: "Starter fork", x: -18 }],
      ["knife", { name: "Starter knife", x: 17.5 }],
      ["spoon", { name: "Dessert spoon", x: 0, y: 29.5, turn: 90 }],
      ["side-plate"],
      ["glass", { name: "Fizz glass", x: 8, y: 42, width: 5, height: 5 }],
      ["card", { x: 0, y: 14.5 }],
      ["favour"],
    ],
    middle: [["flowers"], ["candle"], ["candle", { x: -18 }], ["number"]],
  },
  { id: "sharing", name: "Sharing platters", place: DINNER, middle: [["platter", { y: -14 }], ["platter", { y: 14 }], ["candle", { x: 24 }], ["number", { x: -25, y: 0 }]] },
  {
    id: "tea",
    name: "Afternoon tea",
    place: [["plate", { name: "Tea plate", width: 19, height: 19, y: 12 }], ["knife", { x: 12, height: 17, y: 12 }], ["napkin", { x: -15, y: 12, width: 8, height: 15 }], ["cup"]],
    middle: [["other", { name: "Cake stand", width: 26, height: 26, y: 0 }], ["other", { name: "Teapot", width: 16, height: 11, x: -23, y: 0 }], ["other", { name: "Milk and sugar", width: 13, height: 9, x: 22, y: 0 }], ["number"]],
  },
  {
    id: "banquet",
    name: "Turntable banquet",
    place: [["plate", { width: 21, height: 21, y: 12.5 }], ["spoon", { x: 13.5 }], ["other", { name: "Chopsticks", width: 1.4, height: 23, x: 17, y: 14 }], ["cup", { name: "Tea cup", width: 8, height: 8, x: 11, y: 30 }], ["napkin", { y: 12.5 }]],
    middle: [["turntable"], ["flowers", { width: 18, height: 18 }]],
  },
  {
    id: "barn",
    name: "Barn runner and jars",
    place: [["plate"], ["fork"], ["knife"], ["napkin"], ["glass", { name: "Jam jar glass" }]],
    middle: [["runner", { width: 90, height: 24 }], ["flowers", { name: "Jar of flowers", width: 11, height: 11, x: -18 }], ["flowers", { name: "Jar of flowers", width: 11, height: 11, x: 18 }], ["candle", { x: 0 }]],
  },
];

/** A thing of this kind at its usual size and spot, changed by `patch`. */
export function newItem(id: string, kind: SetupItemKind, patch: Partial<Omit<SetupItem, "id" | "kind">> = {}): SetupItem {
  const { name, width, height, x, y } = KINDS[kind];
  return { id, kind, name, width, height, x, y, turn: 0, colour: "", brings: "venue", ...patch };
}
