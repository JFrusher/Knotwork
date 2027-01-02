import type { SetupItemKind } from "@/lib/model/types";

/** Where a thing belongs when it is first added. */
export type Where = "place" | "middle";

interface Kind {
  name: string;
  width: number;
  height: number;
  where: Where;
  /** Where it starts: at a place, across and in from the edge; in the middle, from the centre. */
  x: number;
  y: number;
  /** Drawn in this until the couple choose a colour. */
  colour: string;
}

/** A tablecloth until there is a colour for it. */
export const CLOTH = "#f6efe0";

const CHINA = "#fffdf8";
const METAL = "#c3c6ca";
const CLEAR = "#e8f0f2";

/**
 * Every thing that can go on a table, at a usual size in centimetres. At a
 * place, the usual spots fit the slice each guest has of a 5ft round for eight,
 * which narrows quickly towards the middle.
 */
export const KINDS: Record<SetupItemKind, Kind> = {
  plate: { name: "Plate", width: 25, height: 25, where: "place", x: 0, y: 14.5, colour: CHINA },
  "side-plate": { name: "Side plate", width: 12, height: 12, where: "place", x: -9, y: 38, colour: CHINA },
  fork: { name: "Fork", width: 2.4, height: 19, where: "place", x: -15, y: 13, colour: METAL },
  knife: { name: "Knife", width: 2, height: 21, where: "place", x: 15, y: 13, colour: METAL },
  spoon: { name: "Spoon", width: 3.6, height: 17, where: "place", x: 18, y: 13, colour: METAL },
  glass: { name: "Glass", width: 7, height: 7, where: "place", x: 6, y: 35, colour: CLEAR },
  napkin: { name: "Napkin", width: 9, height: 18, where: "place", x: 0, y: 14.5, colour: "#dfe5d8" },
  card: { name: "Name card", width: 9, height: 4, where: "place", x: -7, y: 31, colour: CHINA },
  menu: { name: "Menu", width: 10.5, height: 21, where: "place", x: 0, y: 14.5, colour: CHINA },
  favour: { name: "Favour", width: 5, height: 5, where: "place", x: -1, y: 47, colour: "#ead3d0" },
  cup: { name: "Cup and saucer", width: 13, height: 13, where: "place", x: 11, y: 32, colour: CHINA },
  platter: { name: "Sharing platter", width: 36, height: 24, where: "middle", x: 0, y: 0, colour: CHINA },
  turntable: { name: "Turntable", width: 60, height: 60, where: "middle", x: 0, y: 0, colour: "#d9c7a8" },
  flowers: { name: "Flowers", width: 26, height: 26, where: "middle", x: 0, y: 0, colour: "#b7c4ae" },
  candle: { name: "Candle", width: 6, height: 6, where: "middle", x: 18, y: 0, colour: "#f1d99a" },
  number: { name: "Table number", width: 10, height: 4, where: "middle", x: 0, y: 18, colour: CHINA },
  runner: { name: "Runner", width: 100, height: 30, where: "middle", x: 0, y: 0, colour: "#d8c9ae" },
  other: { name: "Something else", width: 12, height: 12, where: "middle", x: 0, y: -20, colour: CHINA },
};
