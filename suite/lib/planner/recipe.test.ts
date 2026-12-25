import { expect, test } from "vitest";
import { dated } from "./recipe";

const job = (text: string, weeks: number) => ({ id: crypto.randomUUID(), text, weeks });

test("each job is dated from the wedding day, and one they already have is not added twice", () => {
  const had = [{ id: crypto.randomUUID(), text: "Book the venue visit", due: "", done: true, doneOn: "", theirs: false }];
  const added = dated([job("book the venue visit", 52), job("Chase menu choices", 8), job("Ask for a review", -1)], "2027-06-12", had);
  expect(added.map(({ text, due }) => [text, due])).toEqual([
    ["Chase menu choices", "2027-04-17"],
    ["Ask for a review", "2027-06-19"],
  ]);
});
