import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { keepSavedHistory } from "@/lib/keepSavedHistory";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";

const year = (fy: string, revenue: number, netIncome: number) => ({
  date: `${fy}-12-31`, symbol: "T", fiscalYear: fy, revenue, grossProfit: 0, operatingExpenses: 0, netIncome,
});
const quarter = (date: string, revenue: number) => ({ date, symbol: "T", revenue, grossProfit: 0, operatingExpenses: 0, netIncome: 0 });

function bundle(over: Partial<StockAnalysisBundle>): StockAnalysisBundle {
  return {
    quote: { symbol: "T", name: "T", price: 1, change: 0, changesPercentage: 0 },
    income: [], cashFlow: [], balanceSheet: [], historical: [],
    investor: {} as StockAnalysisBundle["investor"],
    incomeQuarterly: [], cashFlowQuarterly: [], balanceSheetQuarterly: [], dividendQuarterly: [],
    ...over,
  };
}

describe("keepSavedHistory", () => {
  it("keeps saved years, quarters and numbers the new fetch lacks, and takes the new ones", () => {
    const fresh = bundle({ income: [year("2024", 90, 0), year("2025", 101, 11)], incomeQuarterly: [quarter("2025-12-31", 30)] });
    const saved = bundle({
      income: [year("2022", 70, 7), year("2023", 80, 8), year("2024", 91, 9)],
      incomeQuarterly: [quarter("2025-06-30", 20), quarter("2025-12-28", 29)],
    });
    assert.equal(keepSavedHistory(fresh, saved), true);
    assert.deepEqual(fresh.income.map((r) => [r.fiscalYear, r.revenue, r.netIncome]), [["2022", 70, 7], ["2023", 80, 8], ["2024", 90, 9], ["2025", 101, 11]]);
    assert.deepEqual(fresh.incomeQuarterly.map((r) => [r.date, r.revenue]), [["2025-06-30", 20], ["2025-12-31", 30]]);
    assert.equal(fresh.cashFlow.length, 4);
  });

  it("lets saved filings win over a fallback source", () => {
    const fresh = bundle({ income: [year("2024", 90, 5), year("2025", 100, 10)] });
    keepSavedHistory(fresh, bundle({ income: [year("2024", 91, 9)] }), { savedWins: true });
    assert.deepEqual(fresh.income.map((r) => [r.fiscalYear, r.revenue]), [["2024", 91], ["2025", 100]]);
  });

  it("does not mix numbers after a split or a change of currency", () => {
    const fresh = bundle({ income: [year("2024", 900, 90)] });
    assert.equal(keepSavedHistory(fresh, bundle({ income: [year("2023", 8, 1), year("2024", 9, 1)] })), false);
    assert.equal(fresh.income.length, 1);
  });

  it("shows everything saved when the new fetch found no statements", () => {
    const fresh = bundle({});
    assert.equal(keepSavedHistory(fresh, bundle({ income: [year("2024", 9, 1)] })), true);
    assert.equal(fresh.income.length, 1);
  });
});
