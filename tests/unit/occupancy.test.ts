import { test } from "node:test";
import assert from "node:assert/strict";
import { stayCovers, type StayDates } from "../../server/domain/reports.ts";

const stay = (s: Partial<StayDates>): StayDates => ({
  startDate: "2026-01-10",
  endDate: null,
  moveOutDate: null,
  status: "active",
  ...s,
});
const months = (t: StayDates, list: string[]) => list.filter((m) => stayCovers(t, m));
const YEAR = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);

test("an active stay covers every month from the month it started, the first month included", () => {
  assert.deepEqual(months(stay({}), ["2025-12", "2026-01", "2026-06", "2027-03"]), ["2026-01", "2026-06", "2027-03"]);
});

test("after a move-out the unit is vacant from the month after the move-out month", () => {
  const t = stay({ status: "ended", moveOutDate: "2026-05-20" });
  assert.deepEqual(months(t, YEAR), ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"]);
});

test("the move-out date wins over a later lease end date", () => {
  const t = stay({ status: "ended", moveOutDate: "2026-03-31", endDate: "2026-12-31" });
  assert.deepEqual(months(t, YEAR), ["2026-01", "2026-02", "2026-03"]);
});

test("a scheduled move-out on an active stay ends occupancy in that month too", () => {
  const t = stay({ moveOutDate: "2026-04-15" });
  assert.equal(stayCovers(t, "2026-04"), true);
  assert.equal(stayCovers(t, "2026-05"), false);
});

test("an ended stay without a move-out date ends with its lease", () => {
  const t = stay({ status: "ended", endDate: "2026-02-28" });
  assert.deepEqual(months(t, YEAR), ["2026-01", "2026-02"]);
});

test("an active holdover past its lease end still counts as occupied", () => {
  const t = stay({ endDate: "2026-03-31" });
  assert.deepEqual(months(t, YEAR), YEAR);
});

test("an ended stay with neither date covers nothing, and no stay covers months before it started", () => {
  assert.deepEqual(months(stay({ status: "ended" }), YEAR), []);
  assert.deepEqual(months(stay({ startDate: "2026-08-01" }), ["2026-06", "2026-07"]), []);
});
