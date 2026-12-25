import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import { applyYahooFundamentalsToBundle, type YahooFundamentalsPayload } from "@/lib/yahooFundamentalsMerge";

const row = (date: string, values: object) => ({ date: new Date(date), ...values });
const payload = {
  finA: [
    row("2025-12-31", { totalRevenue: 1000, netIncome: 100 }),
    row("2024-12-31", { totalRevenue: 900, netIncome: 80 }),
    row("2023-12-31", {}),
  ],
  cfA: [row("2025-12-31", { freeCashFlow: 70, operatingCashFlow: 90 })],
  bsA: [row("2025-12-31", { totalAssets: 5000 })],
  finQ: [],
  cfQ: [],
  bsQ: [],
} as unknown as YahooFundamentalsPayload;

function emptyBundle(): StockAnalysisBundle {
  return {
    quote: { symbol: "TEST.DE", name: "Test", price: 1, change: 0, changesPercentage: 0 },
    income: [],
    cashFlow: [],
    balanceSheet: [],
    historical: [],
    investor: { currency: "EUR" } as StockAnalysisBundle["investor"],
    incomeQuarterly: [],
    cashFlowQuarterly: [],
    balanceSheetQuarterly: [],
    dividendQuarterly: [],
  };
}

describe("applyYahooFundamentalsToBundle", () => {
  it("shows Yahoo's annual years when no other source has the company", () => {
    const bundle = emptyBundle();
    applyYahooFundamentalsToBundle(bundle, payload);
    assert.deepEqual(bundle.income.map((r) => [r.fiscalYear, r.revenue, r.netIncome]), [["2024", 900, 80], ["2025", 1000, 100]]);
    assert.equal(bundle.cashFlow[0].freeCashFlow, 70);
    assert.equal(bundle.balanceSheet[0].totalAssets, 5000);
    applyYahooFundamentalsToBundle(bundle, payload);
    assert.equal(bundle.income.length, 2);
  });

  it("adds no years to a company that already has filings", () => {
    const bundle = emptyBundle();
    bundle.income = [
      { date: "2025-12-31", symbol: "TEST.DE", fiscalYear: "2025", revenue: 990, grossProfit: 1, operatingExpenses: 1, netIncome: 99 },
    ];
    applyYahooFundamentalsToBundle(bundle, payload, "fill-gaps");
    assert.deepEqual(bundle.income.map((r) => [r.fiscalYear, r.revenue]), [["2025", 990]]);
    assert.equal(bundle.balanceSheet.length, 0);
  });
});
