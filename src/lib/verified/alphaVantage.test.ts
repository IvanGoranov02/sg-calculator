import assert from "node:assert/strict";
import { test } from "node:test";

import { acceptBackfill, alphaVantagePeriods, alphaVantageSymbol, type AvStatements } from "./alphaVantage";
import type { PeriodRow } from "./periods";
import { pickQueue } from "./service";

const ENDS = ["2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31", "2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"];

function av(currency = "TWD", scale = 1): AvStatements {
  return {
    income: ENDS.map((end, i) => ({
      fiscalDateEnding: end,
      reportedCurrency: currency,
      totalRevenue: String((100 + i * 10) * scale),
      grossProfit: String(50 * scale),
      operatingExpenses: "None",
      netIncome: String((40 + i) * scale),
    })),
    balance: ENDS.map((end) => ({ fiscalDateEnding: end, totalAssets: String(1000 * scale), commonStockSharesOutstanding: "10" })),
    cash: ENDS.map((end) => ({ fiscalDateEnding: end, operatingCashflow: String(60 * scale), capitalExpenditures: "20", dividendPayout: "5" })),
  };
}

function q(end: string, i: number, eps?: number): PeriodRow {
  return {
    symbol: "TSM",
    kind: "Q",
    end,
    trust: "single",
    source: "yahoo",
    data: {
      inc: { revenue: 100 + i * 10, grossProfit: 50, operatingExpenses: 0, netIncome: 40 + i, dilutedEps: eps },
      bs: { totalAssets: 1000 } as PeriodRow["data"]["bs"],
    },
  };
}

function year(end: string, revenue: number, netIncome: number): PeriodRow {
  return { symbol: "TSM", kind: "A", end, trust: "filed", source: "sec", data: { inc: { revenue, grossProfit: 0, operatingExpenses: 0, netIncome } } };
}

test("maps quarterly reports with outflows negative and 'None' as missing", () => {
  const { currency, periods } = alphaVantagePeriods(av());
  assert.equal(currency, "TWD");
  assert.equal(periods.length, 8);
  const first = periods[0]!;
  assert.equal(first.end, "2024-03-31");
  assert.equal(first.data.inc.revenue, 100);
  assert.equal(first.data.inc.operatingExpenses, 0);
  assert.equal(first.data.cf?.capitalExpenditure, -20);
  assert.equal(first.data.cf?.dividendsPaid, -5);
  assert.equal(first.data.cf?.freeCashFlow, 40);
  assert.equal(first.data.bs?.totalAssets, 1000);
});

test("only US listings are asked", () => {
  assert.equal(alphaVantageSymbol("TSM"), "TSM");
  assert.equal(alphaVantageSymbol("BRK-B"), "BRK.B");
  assert.equal(alphaVantageSymbol("ASML.AS"), null);
  assert.equal(alphaVantageSymbol("VOD.L"), null);
});

test("adds the older quarters when the shared ones agree and years add up", () => {
  // Store knows the newest 4 quarters and FY2024 (= quarters 0..3: revenue 460, net income 166).
  const known = [...ENDS.slice(4).map((e, k) => q(e, k + 4, 4.4 + k / 10)), year("2024-12-31", 460, 166)];
  const res = acceptBackfill(alphaVantagePeriods(av()), known, "TWD");
  assert.equal(res.reason, null);
  assert.equal(res.overlap, 4);
  assert.deepEqual(
    res.rows.map((r) => r.end),
    ENDS.slice(0, 4),
  );
});

test("refuses a source in another currency or unit", () => {
  const known = ENDS.slice(4).map((e, k) => q(e, k + 4));
  assert.equal(acceptBackfill(alphaVantagePeriods(av("USD")), known, "TWD").rows.length, 0);
  const scaled = acceptBackfill(alphaVantagePeriods(av("TWD", 1000)), known, "TWD");
  assert.equal(scaled.rows.length, 0);
  assert.match(scaled.reason ?? "", /disagrees/);
});

test("refuses when there is nothing to compare with", () => {
  const res = acceptBackfill(alphaVantagePeriods(av()), [], "TWD");
  assert.equal(res.rows.length, 0);
  assert.equal(res.reason, "no quarter to compare with");
});

test("drops a year whose quarters do not add up to the filed year", () => {
  const known = [...ENDS.slice(4).map((e, k) => q(e, k + 4)), year("2024-12-31", 900, 166)];
  const res = acceptBackfill(alphaVantagePeriods(av()), known, "TWD");
  assert.equal(res.rows.length, 0);
  assert.match(res.reason ?? "", /add up/);
});

test("per-share figures are dropped when they do not match the other source", () => {
  const known = ENDS.slice(4).map((e, k) => q(e, k + 4, 99));
  const res = acceptBackfill(alphaVantagePeriods(av()), known, "TWD");
  assert.ok(res.rows.length > 0);
  assert.ok(res.rows.every((r) => r.data.inc.dilutedEps === undefined));
});

test("queue asks for older quarters once, and again after a rate-limit wait", () => {
  const prev = process.env.ALPHA_VANTAGE_API_KEY;
  process.env.ALPHA_VANTAGE_API_KEY = "test";
  try {
    const now = Date.parse("2026-12-08T00:00:00Z");
    const later = "2027-03-01T00:00:00Z";
    const base = { version: 1, nextCheckAt: later, profile: "general" as const, periods: 9 };
    const list = pickQueue(
      [
        { ...base, symbol: "TSM", full: false, issues: [] },
        { ...base, symbol: "AAPL", full: true, issues: [] },
        { ...base, symbol: "BABA", full: false, issues: [{ code: "backfill_none", message: "" }] },
        { ...base, symbol: "ASML", full: false, issues: [{ code: "backfill_wait", message: "" }] },
      ],
      now,
    );
    assert.ok(list.includes("TSM"));
    assert.ok(!list.includes("AAPL"));
    assert.ok(!list.includes("BABA"));
    assert.ok(!list.includes("ASML"));
  } finally {
    if (prev === undefined) delete process.env.ALPHA_VANTAGE_API_KEY;
    else process.env.ALPHA_VANTAGE_API_KEY = prev;
  }
});
