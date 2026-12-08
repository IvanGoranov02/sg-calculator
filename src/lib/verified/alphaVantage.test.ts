import assert from "node:assert/strict";
import { test } from "node:test";

import { acceptBackfill, alphaVantagePeriods, alphaVantageSymbol, type AvStatements } from "./alphaVantage";
import type { PeriodRow } from "./periods";
import { HISTORY_PER_RUN, pickQueue } from "./service";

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
  assert.equal(res.reason, "no period to compare with");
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

test("yearly reports come along, and a restated old quarter does not block the rest", () => {
  const src = av();
  src.annual = {
    income: [
      { fiscalDateEnding: "2023-12-31", reportedCurrency: "TWD", totalRevenue: "300", netIncome: "120" },
      { fiscalDateEnding: "2024-12-31", reportedCurrency: "TWD", totalRevenue: "460", netIncome: "166" },
    ],
    balance: [],
    cash: [],
  };
  const mapped = alphaVantagePeriods(src);
  assert.equal(mapped.periods.filter((p) => p.kind === "A").length, 2);
  // Store: 2025 quarters (one restated by 10%) and FY2024.
  const known = [...ENDS.slice(4).map((e, k) => q(e, k + 4)), year("2024-12-31", 460, 166)];
  known[0] = { ...known[0]!, data: { ...known[0]!.data, inc: { ...known[0]!.data.inc, revenue: 154 } } };
  const res = acceptBackfill(mapped, known, "TWD");
  assert.equal(res.reason, null);
  assert.ok(res.rows.some((r) => r.kind === "A" && r.end === "2023-12-31"));
  assert.ok(!res.rows.some((r) => r.kind === "A" && r.end === "2024-12-31"));
  assert.equal(res.rows.filter((r) => r.kind === "Q").length, 4);
});

test("a source period close to a stored one is never added as another period", () => {
  // Stored on the real fiscal end (last Sunday), the source dates it on the month end, revised.
  const known = [...ENDS.slice(4).map((e, k) => q(e, k + 4)), { ...q("2024-12-29", 3), data: { inc: { revenue: 999, grossProfit: 0, operatingExpenses: 0, netIncome: 1 } } }];
  const res = acceptBackfill(alphaVantagePeriods(av()), known, "TWD");
  assert.ok(!res.rows.some((r) => r.end === "2024-12-31"));
  assert.ok(res.rows.some((r) => r.end === "2024-09-30"));
});

test("the newest shared periods must agree", () => {
  const known = ENDS.slice(4).map((e, k) => q(e, k + 4));
  known[3] = { ...known[3]!, data: { ...known[3]!.data, inc: { ...known[3]!.data.inc, revenue: 500 } } };
  const res = acceptBackfill(alphaVantagePeriods(av()), known, "TWD");
  assert.equal(res.rows.length, 0);
  assert.match(res.reason ?? "", /disagrees/);
});

test("queue asks every company once for older history, a few per run, short histories first", () => {
  const prev = process.env.ALPHA_VANTAGE_API_KEY;
  process.env.ALPHA_VANTAGE_API_KEY = "test";
  try {
    const now = Date.parse("2026-12-08T00:00:00Z");
    const later = "2027-03-01T00:00:00Z";
    const base = { version: 1, nextCheckAt: later, profile: "general" as const, periods: 9, depth: 2 };
    const list = pickQueue(
      [
        { ...base, symbol: "AAPL", full: true, issues: [] },
        { ...base, symbol: "TSM", full: false, periods: 5, issues: [{ code: "backfill_done", message: "" }] },
        { ...base, symbol: "BABA", full: false, issues: [{ code: "history3_none", message: "" }] },
        { ...base, symbol: "ASML", full: false, issues: [{ code: "history3_wait", message: "" }] },
        { ...base, symbol: "JPM", full: true, profile: "bank" as const, issues: [] },
      ],
      now,
    );
    const history = list.filter((s) => ["AAPL", "TSM", "BABA", "ASML", "JPM"].includes(s));
    assert.deepEqual(history, ["TSM", "AAPL"]);
    const many = Array.from({ length: 30 }, (_, i) => ({ ...base, symbol: `ZZQ${i}`, full: true, issues: [] }));
    assert.equal(pickQueue(many, now).filter((s) => s.startsWith("ZZQ")).length, HISTORY_PER_RUN);
  } finally {
    if (prev === undefined) delete process.env.ALPHA_VANTAGE_API_KEY;
    else process.env.ALPHA_VANTAGE_API_KEY = prev;
  }
});

test("newest periods only need revenue and net income to agree; other lines count in the overall share", () => {
  const known = ENDS.slice(4).map((e, k) => q(e, k + 4));
  // Newest stored quarter: total assets differ (another source's balance sheet), statements agree.
  known[3] = { ...known[3]!, data: { ...known[3]!.data, bs: { totalAssets: 1300 } as PeriodRow["data"]["bs"] } };
  const many = [...known, ...ENDS.slice(0, 4).map((e, k) => q(e, k))].sort((a, b) => a.end.localeCompare(b.end));
  // 7 of 8 shared agree: accepted; nothing new to add, but no refusal over the newest quarter.
  const res = acceptBackfill(alphaVantagePeriods(av()), many, "TWD");
  assert.equal(res.reason, "nothing new");
  assert.equal(res.overlap, 7);
});
