import { test } from "node:test";
import assert from "node:assert/strict";
import { firstName } from "../../shared/format.ts";
import { arrearsReminderText } from "../../src/lib/links.ts";

test("firstName skips titles, with or without a full stop, in any case", () => {
  assert.equal(firstName("Ms. Annapoorna Iyer"), "Annapoorna");
  assert.equal(firstName("ms annapoorna"), "annapoorna");
  assert.equal(firstName("Shri Ramesh Kumar"), "Ramesh");
  assert.equal(firstName("SMT. Lakshmi Devi"), "Lakshmi");
  assert.equal(firstName("Dr. Prof. Meera Rao"), "Meera");
  assert.equal(firstName("M/s Balaji Stores"), "Balaji");
  assert.equal(firstName("Mr & Mrs Sharma"), "Sharma");
});

test("firstName keeps names that only look like titles, and plain names", () => {
  assert.equal(firstName("Ravi Kumar"), "Ravi");
  assert.equal(firstName("Msakshi Rao"), "Msakshi");
  assert.equal(firstName("Srinivas"), "Srinivas");
  assert.equal(firstName("  Priya   Nair "), "Priya");
  assert.equal(firstName("रमेश कुमार"), "रमेश");
});

test("firstName falls back to the first word when there is nothing but a title, and to '' when empty", () => {
  assert.equal(firstName("Mr."), "Mr.");
  assert.equal(firstName(""), "");
  assert.equal(firstName(undefined as unknown as string), "");
});

const pending = (text: string) => /is pending for (.*): ₹/.exec(text)?.[1];

test("one open month is named with its year", () => {
  const text = arrearsReminderText({ tenantName: "Ms. Asha Verma", unitLabel: "G-02", months: ["2026-05"], total: 8750 }, "Ravi");
  assert.equal(
    text,
    'Hi Asha, a gentle reminder that rent for G-02 is pending for May 2026: ₹8,750 in all. You can pay by UPI from the pOS app and tap "I have paid". Thank you! – Ravi',
  );
});

test("months in one year share the year at the end, in calendar order whatever order they came in", () => {
  const text = arrearsReminderText({ tenantName: "Asha", unitLabel: "G-02", months: ["2026-07", "2026-05", "2026-06"], total: 26250 }, "Ravi");
  assert.equal(pending(text), "May, June and July 2026");
  assert.match(text, /₹26,250 in all/);
});

test("two months read 'X and Y', and a year change puts the year after the last month of each year", () => {
  const two = arrearsReminderText({ tenantName: "Asha", unitLabel: "G-02", months: ["2026-06", "2026-05"], total: 1 }, "R");
  assert.equal(pending(two), "May and June 2026");
  const across = arrearsReminderText({ tenantName: "Asha", unitLabel: "G-02", months: ["2026-01", "2025-12", "2026-02"], total: 1 }, "R");
  assert.equal(pending(across), "December 2025, January and February 2026");
  const split = arrearsReminderText({ tenantName: "Asha", unitLabel: "G-02", months: ["2025-11", "2025-12", "2026-01"], total: 1 }, "R");
  assert.equal(pending(split), "November, December 2025 and January 2026");
});

test("a month listed twice is named once, and a missing unit label leaves no gap", () => {
  const text = arrearsReminderText({ tenantName: "Shri Ramesh", unitLabel: "", months: ["2026-05", "2026-05"], total: 500 }, "R");
  assert.equal(pending(text), "May 2026");
  assert.match(text, /^Hi Ramesh, a gentle reminder that rent is pending for May 2026: ₹500 in all\./);
});
