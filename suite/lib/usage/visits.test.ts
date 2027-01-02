import { expect, test } from "vitest";
import { visitBuckets } from "./visits";

test("totals each step, all visitors and those in the example, with the phone share", () => {
  const rows = [
    { step: "/", phone: true, example: false, count: 6 },
    { step: "/", phone: false, example: false, count: 2 },
    { step: "example-opened", phone: true, example: true, count: 3 },
    { step: "/seating", phone: false, example: true, count: 1 },
  ];
  expect(visitBuckets(rows)).toEqual({
    all: [
      { label: "Front page", value: 8 },
      { label: "Opened the example", value: 3 },
      { label: "Seating", value: 1 },
    ],
    example: [{ label: "Seating", value: 1 }],
    phone: 75,
  });
});
