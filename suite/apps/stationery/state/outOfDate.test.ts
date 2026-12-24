import { beforeEach, expect, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { changedSincePrinted, useStationery } from "./store";
import { printBasis } from "./printed";
import { artefactsOf } from "../core/data/parts";

const guest = (id: string, firstName: string) => ({ id, firstName, lastName: "Vane", assignedTableId: "t1" });
const room = (guests: Record<string, unknown>) => {
  const raw = { ...useKnotworkStore.getState().raw, guests, seating: { tables: { t1: { id: "t1", label: "Table 1", assignedGuestIds: Object.keys(guests) } } } };
  useKnotworkStore.setState({ raw, doc: migrate(raw) });
};
const check = () => changedSincePrinted(useKnotworkStore.getState());
const print = () => {
  const s = useStationery.getState();
  s.notePrinted(s.pieceId, artefactsOf(s.template, s.rows, s.headers, s.rowIds), false, printBasis(s.template, s.room));
};

beforeEach(() => {
  const raw = emptyKnotwork() as unknown as Record<string, unknown>;
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  useStationery.getState().clearAll();
});

test("says nothing before anything is printed, or when nothing has changed", async () => {
  room({ g1: guest("g1", "Eleanor") });
  expect(await check()).toEqual([]);
  print();
  expect(await check()).toEqual([]);
});

test("counts the cards a later change made wrong, and those no longer needed", async () => {
  room({ g1: guest("g1", "Eleanor"), g2: guest("g2", "Tobias") });
  print();
  room({ g1: guest("g1", "Elinor") });
  expect(await check()).toMatchObject([{ pieceId: useStationery.getState().pieceId, changed: 1, gone: 1 }]);
});
