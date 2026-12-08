/** Shared shapes for stock analysis UI (bundle may come from Gemini + DB cache). */

export type StockQuote = {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changesPercentage: number;
  marketState?: string;
  postMarketPrice?: number | null;
  postMarketChange?: number | null;
  postMarketChangePercent?: number | null;
  preMarketPrice?: number | null;
  preMarketChange?: number | null;
  preMarketChangePercent?: number | null;
  /** Next earnings date (Yahoo; may be approximate). Never a past date when set. */
  earningsDate?: string | null;
  /** True when earningsDate was projected (~91d) because Yahoo only had past dates. */
  earningsDateEstimated?: boolean;
};

export type IncomeStatementAnnual = {
  date: string;
  symbol: string;
  fiscalYear: string;
  revenue: number;
  grossProfit: number;
  operatingExpenses: number;
  netIncome: number;
  /** Operating income when Yahoo reports it (for margins). */
  operatingIncome?: number;
  /** EBITDA when Yahoo reports it. */
  ebitda?: number;
  dilutedEps?: number;
  /** Weighted average diluted shares (fundamentals time series). */
  dilutedAverageShares?: number;
};

export type BalanceSheetAnnual = {
  date: string;
  symbol: string;
  fiscalYear: string;
  totalAssets: number | null;
  totalDebt: number | null;
  netDebt: number | null;
  stockholdersEquity: number | null;
  cashAndCashEquivalents: number | null;
  totalCurrentAssets: number | null;
  totalCurrentLiabilities: number | null;
  inventory: number | null;
  accountsReceivable: number | null;
  goodwill: number | null;
  longTermDebt: number | null;
  /** Capital / finance lease obligations when reported (FMP, Yahoo, EDGAR, Gemini). */
  capitalLeaseObligations?: number | null;
};

export type CashFlowAnnual = {
  date: string;
  symbol: string;
  fiscalYear: string;
  freeCashFlow: number;
  operatingCashFlow: number | null;
  capitalExpenditure: number | null;
  investingCashFlow: number | null;
  financingCashFlow: number | null;
  dividendsPaid: number | null;
  stockRepurchase: number | null;
};

/** Quarterly income statement (period end date ISO; label formatted in UI). */
export type IncomeStatementQuarter = {
  date: string;
  symbol: string;
  revenue: number;
  grossProfit: number;
  operatingExpenses: number;
  netIncome: number;
  operatingIncome?: number;
  ebitda?: number;
  dilutedEps?: number;
  dilutedAverageShares?: number;
  /**
   * Preliminary: results are announced but the quarterly report is not filed yet, so only
   * revenue and net income are known. Other lines of this quarter are unknown, not zero.
   */
  prelim?: boolean;
};

export type BalanceSheetQuarter = {
  date: string;
  symbol: string;
  totalAssets: number | null;
  totalDebt: number | null;
  netDebt: number | null;
  stockholdersEquity: number | null;
  cashAndCashEquivalents: number | null;
  totalCurrentAssets: number | null;
  totalCurrentLiabilities: number | null;
  inventory: number | null;
  accountsReceivable: number | null;
  goodwill: number | null;
  longTermDebt: number | null;
  /** Capital / finance lease obligations when reported (FMP, Yahoo, EDGAR, Gemini). */
  capitalLeaseObligations?: number | null;
};

export type CashFlowQuarter = {
  date: string;
  symbol: string;
  freeCashFlow: number;
  operatingCashFlow: number | null;
  capitalExpenditure: number | null;
  investingCashFlow: number | null;
  financingCashFlow: number | null;
  dividendsPaid: number | null;
  stockRepurchase: number | null;
};

/** Quarterly dividend per share from Yahoo financials (`DividendPerShare`), when available. */
export type DividendQuarterlyPoint = {
  date: string;
  dividendPerShare: number | null;
};

/** Bank-specific lines for one period (null when the source does not report the line). */
export type BankLines = {
  netInterestIncome: number | null;
  nonInterestIncome: number | null;
  nonInterestExpense: number | null;
  /** Positive = money set aside for expected loan losses. */
  provisionForCreditLosses: number | null;
  deposits: number | null;
  /** Loans net of the allowance for credit losses. */
  loans: number | null;
};

export type BankPeriod = BankLines & { date: string; fiscalYear?: string };

/** Revenue of one business line for one period (from the segment note of a filing). */
export type SegmentPeriod = { date: string; values: Record<string, number> };

export type CompanySegments = {
  /** Display names in a stable order (largest first by the latest period). */
  names: string[];
  annual: SegmentPeriod[];
  quarterly: SegmentPeriod[];
};

export type HistoricalEodBar = {
  /** ISO date (daily) or datetime (intraday) */
  date: string;
  close: number;
  high?: number;
  low?: number;
  volume?: number;
};

/** Price chart range (1D uses intraday when available). */
export type PerformanceRange = "1d" | "1w" | "1m" | "3m" | "6m" | "ytd" | "1y" | "5y" | "max";

export type ChartMetric = "price" | "revenue" | "netIncome" | "freeCashFlow" | "eps";

/** Yahoo quoteSummary–derived fields for investor-facing tables (mostly TTM / snapshot). */
export type InvestorMetrics = {
  currency: string;
  marketCap: number | null;
  enterpriseValue: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  pegRatio: number | null;
  priceToSales: number | null;
  priceToBook: number | null;
  enterpriseToRevenue: number | null;
  enterpriseToEbitda: number | null;
  beta: number | null;
  fiftyTwoWeekLow: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyDayAverage: number | null;
  twoHundredDayAverage: number | null;
  regularMarketVolume: number | null;
  averageDailyVolume3Month: number | null;
  grossMargins: number | null;
  operatingMargins: number | null;
  profitMargins: number | null;
  returnOnEquity: number | null;
  returnOnAssets: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  quickRatio: number | null;
  totalCash: number | null;
  totalDebt: number | null;
  dividendRate: number | null;
  dividendYield: number | null;
  payoutRatio: number | null;
  trailingEps: number | null;
  forwardEps: number | null;
  bookValue: number | null;
  revenuePerShare: number | null;
  sharesOutstanding: number | null;
  floatShares: number | null;
  heldPercentInsiders: number | null;
  heldPercentInstitutions: number | null;
  shortPercentOfFloat: number | null;
  targetMeanPrice: number | null;
  targetMedianPrice: number | null;
  recommendationKey: string | null;
  numberOfAnalystOpinions: number | null;
};

export type StockAnalysisBundle = {
  quote: StockQuote;
  /** EUR per 1 USD (from Yahoo EURUSD=X), for optional display toggle; set when prices refresh. */
  eurPerUsd?: number | null;
  income: IncomeStatementAnnual[];
  cashFlow: CashFlowAnnual[];
  /** Annual balance sheet lines aligned to income fiscal years. */
  balanceSheet: BalanceSheetAnnual[];
  /** Daily OHLCV, long history for range selector */
  historical: HistoricalEodBar[];
  /** 5m bars (recent sessions) for 1D view; optional if fetch fails */
  intraday?: HistoricalEodBar[];
  /** Valuation, margins, ownership — from quote + quoteSummary when available */
  investor: InvestorMetrics;
  /** Last N quarters — for trend charts (may be empty if fetch fails). */
  incomeQuarterly: IncomeStatementQuarter[];
  cashFlowQuarterly: CashFlowQuarter[];
  balanceSheetQuarterly: BalanceSheetQuarter[];
  /** Same quarter order as `incomeQuarterly` (aligned by date). */
  dividendQuarterly: DividendQuarterlyPoint[];
  /** Present only for banks: the lines that matter for them (instead of gross profit / free cash flow). */
  bank?: { annual: BankPeriod[]; quarterly: BankPeriod[] };
  /** Revenue by business line, when the filings break it out. */
  segments?: CompanySegments;
};

/**
 * True when income statement core lines are all zero / unusable — omit from UI (charts & tables).
 * Negative values count as real data.
 */
export function isEmptyIncomeStatementCore(r: {
  revenue: number;
  netIncome: number;
  grossProfit: number;
  operatingIncome?: number;
}): boolean {
  const meaningful = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n !== 0;
  };
  if (meaningful(r.revenue)) return false;
  if (meaningful(r.netIncome)) return false;
  if (meaningful(r.grossProfit)) return false;
  if (r.operatingIncome != null && meaningful(r.operatingIncome)) return false;
  return true;
}

export function sortIncomeByYearAsc(rows: IncomeStatementAnnual[]): IncomeStatementAnnual[] {
  return [...rows].sort((a, b) => Number(a.fiscalYear) - Number(b.fiscalYear));
}

export function sortQuarterlyByDateAsc<T extends { date: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.date.localeCompare(b.date));
}
