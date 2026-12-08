import assert from "node:assert/strict";
import { test } from "node:test";

import { filterAnnualRowsByPeriod, filterQuarterlyChartRowsByPeriod } from "../stockPeriodCore";
import { acceptBackfill, alphaVantagePeriods, backfillQuartersFailingYears, type AvStatements } from "./alphaVantage";
import { applyStoreChanges, deriveMissingQuarters, planStoreChanges, type PeriodRow } from "./periods";
import { HISTORY_DEPTH, pickQueue } from "./service";

function row(kind: "A" | "Q", end: string, revenue: number, netIncome: number, ocf?: number): PeriodRow {
  return {
    symbol: "TSM",
    kind,
    end,
    trust: "filed",
    source: "sec",
    data: {
      inc: { revenue, grossProfit: revenue / 2, operatingExpenses: revenue / 10, netIncome },
      ...(ocf != null
        ? {
            cf: {
              freeCashFlow: ocf - 10,
              operatingCashFlow: ocf,
              capitalExpenditure: -10,
              investingCashFlow: null,
              financingCashFlow: null,
              dividendsPaid: null,
              stockRepurchase: null,
            },
          }
        : {}),
    },
  };
}

const FY = row("A", "2022-12-31", 2264, 1017, 1610);

test("a missing fourth quarter is the year minus the other three", () => {
  const rows = [FY, row("Q", "2022-03-31", 491, 203, 380), row("Q", "2022-06-30", 534, 237, 400), row("Q", "2022-09-30", 613, 281, 420)];
  const out = deriveMissingQuarters(rows);
  assert.equal(out.length, 1);
  const q4 = out[0]!;
  assert.equal(q4.end, "2022-12-31");
  assert.equal(q4.data.inc.revenue, 2264 - 491 - 534 - 613);
  assert.equal(q4.data.inc.netIncome, 1017 - 203 - 237 - 281);
  assert.equal(q4.data.cf?.operatingCashFlow, 1610 - 380 - 400 - 420);
  assert.equal(q4.data.derived, true);
  assert.equal(q4.data.inc.dilutedEps, undefined);
});

test("a missing middle quarter lands on its own quarter end", () => {
  const rows = [FY, row("Q", "2022-03-31", 491, 203), row("Q", "2022-09-30", 613, 281), row("Q", "2022-12-31", 626, 296)];
  const out = deriveMissingQuarters(rows);
  assert.deepEqual(
    out.map((p) => p.end),
    ["2022-06-30"],
  );
  assert.equal(out[0]!.data.cf, undefined);
});

test("nothing is computed from two quarters, or when the result is implausible", () => {
  assert.equal(deriveMissingQuarters([FY, row("Q", "2022-03-31", 491, 203), row("Q", "2022-06-30", 534, 237)]).length, 0);
  // Quarters already add up to more than the year: the "missing" one would be negative.
  assert.equal(deriveMissingQuarters([FY, row("Q", "2022-03-31", 900, 203), row("Q", "2022-06-30", 900, 237), row("Q", "2022-09-30", 900, 281)]).length, 0);
});

test("the real quarter replaces a computed one", () => {
  const stored = [FY, row("Q", "2022-03-31", 491, 203), row("Q", "2022-06-30", 534, 237), row("Q", "2022-09-30", 613, 281)];
  const computed = deriveMissingQuarters(stored).map((p): PeriodRow => ({ symbol: "TSM", kind: p.kind, end: p.end, trust: "single", source: "derived", data: p.data }));
  const withComputed = applyStoreChanges(stored, planStoreChanges(stored, computed));
  const real: PeriodRow = { ...row("Q", "2022-12-31", 625.5, 296), trust: "single", source: "alphavantage" };
  const after = applyStoreChanges(withComputed, planStoreChanges(withComputed, [real]));
  const q4 = after.find((r) => r.kind === "Q" && r.end === "2022-12-31")!;
  assert.equal(q4.source, "alphavantage");
  assert.equal(q4.data.derived, undefined);
  // And a computed quarter never replaces a real one.
  assert.equal(planStoreChanges(after, computed).upserts.length, 0);
});

function avYear(quarters: [string, number, number][]): AvStatements {
  return {
    income: quarters.map(([end, rev, ni]) => ({ fiscalDateEnding: end, reportedCurrency: "TWD", totalRevenue: String(rev), netIncome: String(ni) })),
    balance: [],
    cash: [],
  };
}

test("one wrong source quarter in a year is left out (to be computed); several wrong ones drop the year", () => {
  const known = [FY, row("Q", "2023-03-31", 509, 207), { ...row("A", "2023-12-31", 2162, 838) }];
  const shared: [string, number, number][] = [["2023-03-31", 509, 207]];
  // Q4 reported as the whole year: recognisable, only it goes.
  const oneBad = acceptBackfill(
    alphaVantagePeriods(avYear([["2022-03-31", 491, 203], ["2022-06-30", 534, 237], ["2022-09-30", 613, 281], ["2022-12-31", 2264, 1017], ...shared])),
    known,
    "TWD",
  );
  assert.deepEqual(
    oneBad.rows.map((r) => r.end),
    ["2022-03-31", "2022-06-30", "2022-09-30"],
  );
  assert.match(oneBad.notes?.join(" ") ?? "", /2022: quarter 2022-12-31 recomputed/);
  // Everything scaled wrong: nothing of 2022 is taken.
  const allBad = acceptBackfill(
    alphaVantagePeriods(avYear([["2022-03-31", 49, 20], ["2022-06-30", 53, 23], ["2022-09-30", 61, 28], ["2022-12-31", 62, 29], ...shared])),
    known,
    "TWD",
  );
  assert.equal(allBad.rows.length, 0);
  assert.match(allBad.reason ?? "", /add up/);
});

test("'all years' keeps every period", () => {
  const years = Array.from({ length: 20 }, (_, i) => ({ fiscalYear: String(2006 + i), date: `${2006 + i}-12-31` }));
  assert.equal(filterAnnualRowsByPeriod(years, "all", null, null).length, 20);
  assert.equal(filterAnnualRowsByPeriod(years, "5y", null, null).length, 5);
  const quarters = Array.from({ length: 80 }, (_, i) => ({ periodEnd: new Date(Date.UTC(2006, i * 3 + 3, 0)).toISOString().slice(0, 10) }));
  assert.equal(filterQuarterlyChartRowsByPeriod(quarters, "all", null, null, { min: 2006, max: 2025 }).length, 80);
});

test("companies built before the whole history was collected are rebuilt, largest first", () => {
  const later = "2027-03-01T00:00:00Z";
  const list = pickQueue(
    [
      { symbol: "ZZQ2", version: 1, nextCheckAt: later, profile: "general", periods: 25, depth: 0, full: true, issues: [] },
      { symbol: "AAPL", version: 1, nextCheckAt: later, profile: "general", periods: 25, depth: 0, full: true, issues: [] },
      { symbol: "MSFT", version: 1, nextCheckAt: later, profile: "general", periods: 25, depth: HISTORY_DEPTH, full: true, issues: [] },
    ],
    Date.parse("2026-12-08T00:00:00Z"),
  );
  const mine = list.filter((s) => ["ZZQ2", "AAPL", "MSFT"].includes(s));
  assert.deepEqual(mine, ["AAPL", "ZZQ2"]);
});

test("quarters without revenue (0 = not reported) are not used to compute one", () => {
  const rows = [FY, row("Q", "2022-03-31", 0, 203), row("Q", "2022-06-30", 0, 237), row("Q", "2022-09-30", 0, 281)];
  assert.equal(deriveMissingQuarters(rows).length, 0);
});

test("stored third-source quarters that do not add up to their year are dropped, filed ones kept", () => {
  const av = (end: string, revenue: number, netIncome: number): PeriodRow => ({ ...row("Q", end, revenue, netIncome), trust: "single", source: "alphavantage" });
  const bad = [FY, av("2022-03-31", 491, 180), av("2022-06-30", 534, 210), av("2022-09-30", 613, 250), row("Q", "2022-12-31", 626, 296)];
  assert.deepEqual(
    backfillQuartersFailingYears(bad).map((q) => q.end),
    ["2022-03-31", "2022-06-30", "2022-09-30"],
  );
  const good = [FY, av("2022-03-31", 491, 203), av("2022-06-30", 534, 237), av("2022-09-30", 613, 281), row("Q", "2022-12-31", 626, 296)];
  assert.deepEqual(backfillQuartersFailingYears(good), []);
});
