import { alignAnnualToIncome, alignQuarterlyToIncome, dedupeQuarterlyBundle } from "@/lib/quarterlyAlign";
import {
  sortQuarterlyByDateAsc,
  type StockAnalysisBundle,
} from "@/lib/stockAnalysisTypes";

export const FUNDAMENTALS_HISTORY_YEARS = 5;
export const FUNDAMENTALS_MAX_QUARTERS = FUNDAMENTALS_HISTORY_YEARS * 4;
/** Years the permanent store keeps from the filings (the page still shows the last 5). */
export const STORE_HISTORY_YEARS = 30;

/** Yahoo fundamentalsTimeSeries period1 (rolling 5 calendar years). */
export function fundamentalsPeriod1Iso(asOf: Date = new Date()): string {
  const d = new Date(asOf);
  d.setUTCFullYear(d.getUTCFullYear() - FUNDAMENTALS_HISTORY_YEARS);
  return d.toISOString().slice(0, 10);
}

function sortAnnualByFyLocal<T extends { fiscalYear: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(a.fiscalYear) - Number(b.fiscalYear));
}

/** Keep the last N fiscal years (5 by default, as the page shows) and 4 × N quarters across all statement series. */
export function trimBundleToFundamentalsWindow(bundle: StockAnalysisBundle, years = FUNDAMENTALS_HISTORY_YEARS): void {
  const sym = bundle.quote.symbol.trim().toUpperCase();

  const trimAnnual = <T extends { fiscalYear: string }>(rows: T[]): T[] => {
    const sorted = sortAnnualByFyLocal(rows);
    return sorted.slice(-Math.min(years, sorted.length));
  };

  bundle.income = trimAnnual(bundle.income);
  bundle.cashFlow = trimAnnual(bundle.cashFlow);
  bundle.balanceSheet = trimAnnual(bundle.balanceSheet);

  const alignedAnnual = alignAnnualToIncome(sym, bundle.income, bundle.cashFlow, bundle.balanceSheet);
  bundle.cashFlow = alignedAnnual.cashFlow;
  bundle.balanceSheet = alignedAnnual.balanceSheet;

  dedupeQuarterlyBundle(bundle, sym);

  const takeQ = (rows: { date: string }[]) => {
    const sorted = sortQuarterlyByDateAsc(rows as StockAnalysisBundle["incomeQuarterly"]);
    return sorted.slice(-Math.min(years * 4, sorted.length));
  };

  bundle.incomeQuarterly = takeQ(bundle.incomeQuarterly);
  const alignedQ = alignQuarterlyToIncome(
    sym,
    bundle.incomeQuarterly,
    bundle.cashFlowQuarterly,
    bundle.balanceSheetQuarterly,
    bundle.dividendQuarterly,
  );
  bundle.cashFlowQuarterly = alignedQ.cashFlowQuarterly;
  bundle.balanceSheetQuarterly = alignedQ.balanceSheetQuarterly;
  bundle.dividendQuarterly = alignedQ.dividendQuarterly;
}
