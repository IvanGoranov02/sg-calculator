import assert from "node:assert/strict";
import { test } from "node:test";

import { buildQuarterlyChartRows } from "../fundamentalsChartRows";
import type { StockAnalysisBundle } from "../stockAnalysisTypes";
import { applyStoreChanges, planStoreChanges, releasePeriods, rowsToStatements, type PeriodRow } from "./periods";
import { ttmMetricsFromRows } from "./storeViews";

function q(end: string, revenue: number, netIncome: number, extra?: Partial<PeriodRow>): PeriodRow {
  return {
    symbol: "NVDA",
    kind: "Q",
    end,
    trust: "verified",
    source: "sec+yahoo",
    data: {
      inc: { revenue, grossProfit: revenue * 0.7, operatingExpenses: revenue * 0.1, netIncome },
      cf: {
        freeCashFlow: netIncome,
        operatingCashFlow: netIncome,
        capitalExpenditure: -1,
        investingCashFlow: null,
        financingCashFlow: null,
        dividendsPaid: null,
        stockRepurchase: null,
      },
      bs: { totalAssets: 1000, stockholdersEquity: 500 } as PeriodRow["data"]["bs"],
    },
    ...extra,
  };
}

// 52/53-week fiscal quarters ending on the last Sunday of the month.
const NVDA = [q("2025-10-26", 57, 31.9), q("2026-01-25", 68.1, 42.96), q("2026-04-26", 81.6, 58.32), q("2026-07-26", 96.2, 59.69)];
const RELEASE = [
  { periodEnd: "2026-01-31", revenue: 68.13, netIncome: 42.96 },
  { periodEnd: "2026-04-30", revenue: 81.61, netIncome: 58.32 },
  { periodEnd: "2026-07-31", revenue: 96.22, netIncome: 59.69 },
  { periodEnd: "2026-10-31", revenue: 115.84, netIncome: 65.29 },
];

test("announced quarter after the stored ones becomes a preliminary row on the real fiscal end", () => {
  const add = releasePeriods(RELEASE, NVDA);
  assert.equal(add.length, 1);
  assert.equal(add[0]!.end, "2026-10-25");
  assert.equal(add[0]!.data.prelim, true);
  assert.equal(add[0]!.data.inc.revenue, 115.84);
  assert.equal(add[0]!.data.cf, undefined);
});

test("calendar quarters stay on month ends", () => {
  const rows = [q("2026-03-31", 10, 2), q("2026-06-30", 11, 2)];
  const add = releasePeriods(
    [
      { periodEnd: "2026-06-30", revenue: 11, netIncome: 2 },
      { periodEnd: "2026-09-30", revenue: 12, netIncome: 3 },
    ],
    rows,
  );
  assert.deepEqual(
    add.map((p) => p.end),
    ["2026-09-30"],
  );
});

test("nothing is added when the announcement source disagrees with stored quarters (units, currency)", () => {
  const scaled = RELEASE.map((r) => ({ ...r, revenue: r.revenue * 30, netIncome: r.netIncome * 30 }));
  assert.equal(releasePeriods(scaled, NVDA).length, 0);
  // And nothing when no stored quarter can be compared.
  assert.equal(releasePeriods(RELEASE.slice(3), NVDA).length, 0);
});

test("nothing is added when the store is up to date", () => {
  assert.equal(releasePeriods(RELEASE.slice(0, 3), NVDA).length, 0);
});

test("the filed quarter replaces the preliminary one, even dated differently", () => {
  const prelim: PeriodRow = { ...q("2026-10-25", 115.84, 65.29), trust: "single", source: "release", data: { inc: { revenue: 115.84, grossProfit: 0, operatingExpenses: 0, netIncome: 65.29 }, prelim: true } };
  const stored = [...NVDA, prelim];
  // Same date, same trust from Yahoo: still replaces (the full statements win).
  const yahooRow = { ...q("2026-10-25", 115.84, 65.29), trust: "single" as const, source: "yahoo" as const };
  const a = applyStoreChanges(stored, planStoreChanges(stored, [yahooRow]));
  assert.equal(a.find((r) => r.end === "2026-10-25")?.data.prelim, undefined);
  // Filed with a revised figure and a date 3 weeks off: the preliminary row is removed.
  const filed = q("2026-11-15", 117, 66);
  const b = applyStoreChanges(stored, planStoreChanges(stored, [filed]));
  assert.ok(!b.some((r) => r.end === "2026-10-25"));
  assert.ok(b.some((r) => r.end === "2026-11-15"));
  // A second announcement of the same quarter does not touch it.
  assert.equal(planStoreChanges(stored, [prelim]).upserts.length, 0);
});

test("preliminary quarters have no made-up cash flow, margins or trailing ratios", () => {
  const prelim: PeriodRow = { symbol: "NVDA", kind: "Q", end: "2026-10-25", trust: "single", source: "release", data: { inc: { revenue: 115.84, grossProfit: 0, operatingExpenses: 0, netIncome: 65.29 }, prelim: true } };
  const rows = [...NVDA, prelim];
  const st = rowsToStatements("NVDA", "NVIDIA", "USD", rows);
  assert.equal(st.incomeQuarterly.at(-1)?.prelim, true);
  assert.ok(!st.cashFlowQuarterly.some((c) => c.date === "2026-10-25"));
  assert.ok(!st.balanceSheetQuarterly.some((c) => c.date === "2026-10-25"));

  const bundle = {
    quote: { symbol: "NVDA", name: "NVIDIA", price: 1, change: 0, changesPercentage: 0 },
    income: [],
    cashFlow: [],
    balanceSheet: [],
    historical: [],
    investor: {},
    incomeQuarterly: st.incomeQuarterly,
    // The site's alignment step adds placeholder rows for every quarter; the chart must ignore them.
    cashFlowQuarterly: [...st.cashFlowQuarterly, { ...st.cashFlowQuarterly[0]!, date: "2026-10-25", freeCashFlow: 55 }],
    balanceSheetQuarterly: st.balanceSheetQuarterly,
    dividendQuarterly: st.dividendQuarterly,
  } as unknown as StockAnalysisBundle;
  const chart = buildQuarterlyChartRows(bundle, (d) => d);
  const last = chart.at(-1)!;
  assert.equal(last.revenue, 115.84);
  assert.equal(last.fcf, null);
  assert.equal(last.grossMargin, null);
  assert.equal(last.grossProfit, null);
  assert.ok(last.netMargin != null);

  // Trailing figures use the last four filed quarters.
  const ttm = ttmMetricsFromRows(rows);
  const filedOnly = ttmMetricsFromRows(NVDA);
  assert.deepEqual(ttm, filedOnly);
});

test("overdue companies are looked at twice a day until the new quarter is in", async () => {
  const { overdueDue } = await import("./service");
  const now = Date.parse("2026-12-08T12:00:00Z");
  const nvda = { latestQuarter: "2026-07-26", nextCheckAt: "2026-12-11T09:00:00Z", checkedAt: "2026-12-08T10:00:00Z" };
  assert.equal(overdueDue(nvda, now), false); // checked 2 hours ago
  // Checked recently, but before announced quarters were read: due now.
  assert.equal(overdueDue({ ...nvda, checkedAt: "2026-12-08T09:08:00Z" }, now), true);
  assert.equal(overdueDue({ ...nvda, checkedAt: "2026-12-07T20:00:00Z" }, now), true);
  // Not overdue yet: the report cannot be out.
  assert.equal(overdueDue({ ...nvda, latestQuarter: "2026-09-30", checkedAt: null }, now), false);
  // Next check is within a day anyway.
  assert.equal(overdueDue({ ...nvda, nextCheckAt: "2026-12-08T20:00:00Z", checkedAt: null }, now), false);
});
