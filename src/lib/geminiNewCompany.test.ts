import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { addAiHistory } from "@/lib/geminiNewCompany";
import { hasAiNumbers } from "@/lib/stockCache";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";

const realFetch = globalThis.fetch;
const realKey = process.env.GEMINI_API_KEY;
let calls = 0;

const year = (fy: string, revenue: number) => ({
  date: `${fy}-12-31`, symbol: "T.DE", fiscalYear: fy, revenue, grossProfit: 0, operatingExpenses: 0, netIncome: revenue / 10,
});
const quarter = (date: string, revenue: number) => ({ date, symbol: "T.DE", revenue, grossProfit: 0, operatingExpenses: 0, netIncome: 1 });

function yahoo(income = [year("2024", 100), year("2025", 110)]): StockAnalysisBundle {
  return {
    quote: { symbol: "T.DE", name: "T", price: 1, change: 0, changesPercentage: 0 },
    income, cashFlow: [], balanceSheet: [], historical: [],
    investor: {} as StockAnalysisBundle["investor"],
    incomeQuarterly: [quarter("2025-12-31", 30)], cashFlowQuarterly: [], balanceSheetQuarterly: [], dividendQuarterly: [],
  };
}
function gemini(income: object[], incomeQuarterly: object[] = [], status = 200) {
  globalThis.fetch = async () => {
    calls += 1;
    const text = JSON.stringify({ income, cashFlow: [], balanceSheet: [], incomeQuarterly, cashFlowQuarterly: [], balanceSheetQuarterly: [], dividendQuarterly: [] });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }), { status });
  };
}

beforeEach(() => {
  calls = 0;
  process.env.GEMINI_API_KEY = "test-key";
});
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = realKey;
});

describe("addAiHistory", () => {
  it("adds older periods, keeps Yahoo's numbers and drops periods Yahoo does not have yet", async () => {
    gemini([year("2023", 90), year("2024", 101), year("2025", 111), year("2026", 500)], [quarter("2025-09-30", 27), quarter("2026-03-31", 99)]);
    const bundle = yahoo();
    assert.equal(await addAiHistory(bundle, "T.DE"), "used");
    assert.deepEqual(bundle.income.map((r) => [r.fiscalYear, r.revenue]), [["2023", 90], ["2024", 100], ["2025", 110]]);
    assert.deepEqual(bundle.incomeQuarterly.map((r) => r.date), ["2025-09-30", "2025-12-31"]);
  });

  it("refuses an answer that disagrees with Yahoo, such as another currency", async () => {
    gemini([year("2023", 105), year("2024", 117), year("2025", 129)], [quarter("2025-12-31", 35)]);
    const bundle = yahoo();
    assert.equal(await addAiHistory(bundle, "T.DE"), "none");
    assert.equal(bundle.income.length, 2);
  });

  it("does not ask about funds and listings without reports", async () => {
    gemini([year("2025", 1)]);
    assert.equal(await addAiHistory(yahoo([]), "ETF.DE"), "none");
    assert.equal(calls, 0);
  });

  it("leaves the page as it was when Gemini fails or has no key", async () => {
    gemini([], [], 500);
    const bundle = yahoo();
    assert.equal(await addAiHistory(bundle, "T.DE"), null);
    delete process.env.GEMINI_API_KEY;
    assert.equal(await addAiHistory(bundle, "T.DE"), null);
    assert.equal(calls, 1);
    assert.equal(bundle.income.length, 2);
  });

  it("labels AI numbers and nothing else", () => {
    assert.equal(hasAiNumbers({ ...yahoo(), __aiHistory: "used" } as StockAnalysisBundle), true);
    assert.equal(hasAiNumbers({ ...yahoo(), __fundamentalsSource: "gemini" } as StockAnalysisBundle), true);
    assert.equal(hasAiNumbers({ ...yahoo(), __fundamentalsSource: "edgar" } as StockAnalysisBundle), false);
    assert.equal(hasAiNumbers(yahoo()), false);
  });
});
