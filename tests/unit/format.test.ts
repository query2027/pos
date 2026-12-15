import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRentAmount } from "../../src/lib/format.ts";

test("rent amounts accept Indian grouping and optional blanks without hiding invalid input", () => {
  assert.equal(parseRentAmount(" 1,25,000 "), 125000);
  assert.equal(parseRentAmount("1,25,000.00"), 125000);
  assert.equal(parseRentAmount(""), 0);
  assert.equal(parseRentAmount("", 1), null);
  assert.equal(parseRentAmount("0", 1), null);
  for (const value of ["12oops", "-", ",", "1e5", "-0.1", "100000001", "1,25,000.50", "10.000", "5000 6000"]) {
    assert.equal(parseRentAmount(value), null, value);
  }
});

test("dates and months follow the app language, and English stays as it was", async () => {
  const { addDictionary, setLocale } = await import("../../src/lib/i18n.ts");
  const { dateLabel, monthLabel, monthName, monthShort, longToday } = await import("../../src/lib/format.ts");
  const { termLine, leaseStatusText } = await import("../../src/lib/lease.ts");
  const hi = (await import("../../src/i18n/hi.json", { with: { type: "json" } })).default as Record<string, string>;
  addDictionary("hi", hi);
  assert.equal(dateLabel("2026-12-14"), "14 Dec");
  assert.equal(dateLabel("2026-09-03", true), "3 Sep 2026");
  assert.equal(monthLabel("2026-12"), "Dec 2026");
  assert.equal(monthLabel("2026-12", true), "December 2026");
  assert.equal(monthName("2026-02"), "February");
  assert.match(longToday(), /^[A-Z][a-z]+day, \d{1,2} [A-Z][a-z]+$/);
  setLocale("hi");
  try {
    assert.equal(dateLabel("2026-12-14"), "14 दिस॰");
    assert.equal(dateLabel("2026-03-01", true), "1 मार्च 2026");
    assert.equal(monthLabel("2026-12", true), "दिसंबर 2026");
    assert.equal(monthName("2026-02"), "फ़रवरी");
    assert.equal(monthShort("2026-08"), "अग॰");
    assert.match(longToday(), /^\p{Script=Devanagari}+, \d{1,2} \p{Script=Devanagari}+$/u);
    assert.equal(dateLabel("2026-12-14", true, "en"), "14 Dec 2026");
    assert.equal(termLine({ rent: 12000, startDate: "2026-01-01", endDate: "2026-11-30" }), "1 जन॰ 2026 से 30 नव॰ 2026 तक ₹12,000");
    assert.equal(leaseStatusText({ state: "active", endDate: "2027-03-31" }), "31 मार्च 2027 तक चलेगी।");
  } finally {
    setLocale("en");
  }
});

test("messages sent to tenants keep English dates when the app is in Hindi", async () => {
  const { setLocale } = await import("../../src/lib/i18n.ts");
  const { rentUpiNote, reminderText, arrearsReminderText } = await import("../../src/lib/links.ts");
  setLocale("hi");
  try {
    assert.equal(rentUpiNote("2026-12", "A-101"), "Rent Dec 2026 A-101");
    assert.match(
      reminderText({ tenantName: "Ravi Kumar", month: "2026-12", balance: 5000, dueDate: "2026-12-05", unitLabel: "A-101" }, "Asha"),
      /December 2026 .* 5 December\./,
    );
    assert.match(
      arrearsReminderText({ tenantName: "Ravi", unitLabel: "", months: ["2026-11", "2026-12"], total: 10000 }, "Asha"),
      /November and December 2026/,
    );
  } finally {
    setLocale("en");
  }
});
