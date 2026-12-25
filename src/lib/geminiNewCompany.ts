import { fetchStockBundleFromGemini } from "@/lib/geminiFullStockBundle";
import { keepSavedHistory } from "@/lib/keepSavedHistory";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";

/** Leaves room for the other sources within the page's 120 seconds. */
const BUDGET_MS = 55_000;

export type AiHistory = "used" | "none";

/**
 * Older years and quarters for a company with no filings in FMP or SEC. `bundle` holds what Yahoo
 * reports; its numbers always win. The AI answer is only used when it agrees with Yahoo on the
 * latest shared year (within 5%, so another currency or company is refused), and only for periods
 * up to Yahoo's newest one. Returns null when Gemini did not answer, so it can be asked again later.
 */
export async function addAiHistory(
  bundle: StockAnalysisBundle,
  sym: string,
  onPartStart?: (part: 1 | 2 | 3) => void,
): Promise<AiHistory | null> {
  // Funds, crypto and listings with no reports at all: there is nothing to check an answer against.
  if (!bundle.income.some((r) => r.revenue > 0)) return "none";
  let ai: StockAnalysisBundle;
  try {
    ai = await fetchStockBundleFromGemini(sym, { onPartStart, budgetMs: BUDGET_MS });
  } catch (e) {
    console.warn(`[gemini] ${sym}: no history added:`, e instanceof Error ? e.message : e);
    return null;
  }
  const newest = (rows: { date: string }[]) => rows.reduce((d, r) => (r.date > d ? r.date : d), "");
  const lastYear = newest(bundle.income);
  const lastQuarter = newest(bundle.incomeQuarterly) || lastYear;
  const upTo = <T extends { date: string }>(rows: T[], last: string) => rows.filter((r) => r.date <= last);
  const shared = ai.income.some((r) => r.revenue > 0 && bundle.income.some((b) => b.fiscalYear === r.fiscalYear && b.revenue > 0));
  if (!shared) return "none";
  const older: StockAnalysisBundle = {
    ...ai,
    income: upTo(ai.income, lastYear),
    cashFlow: upTo(ai.cashFlow, lastYear),
    balanceSheet: upTo(ai.balanceSheet, lastYear),
    incomeQuarterly: upTo(ai.incomeQuarterly, lastQuarter),
    cashFlowQuarterly: upTo(ai.cashFlowQuarterly, lastQuarter),
    balanceSheetQuarterly: upTo(ai.balanceSheetQuarterly, lastQuarter),
    dividendQuarterly: upTo(ai.dividendQuarterly, lastQuarter),
    bank: undefined,
    segments: undefined,
  };
  return keepSavedHistory(bundle, older, { tolerance: 0.05 }) ? "used" : "none";
}
