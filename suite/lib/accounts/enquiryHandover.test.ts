import { expect, test } from "vitest";
import { partnersIn } from "./enquiryHandover";

test("an enquiry's names become the two partners", () => {
  expect(partnersIn("Jo and Kit")).toEqual(["Jo", "Kit"]);
  expect(partnersIn(" Sam & Alex ")).toEqual(["Sam", "Alex"]);
  expect(partnersIn("Andy+Sandra")).toEqual(["Andy", "Sandra"]);
  expect(partnersIn("The Patels")).toEqual(["The Patels", ""]);
});
