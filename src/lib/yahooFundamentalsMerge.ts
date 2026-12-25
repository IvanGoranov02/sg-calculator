/**
 * Yahoo fundamentalsTimeSeries: fetch 5y window, merge into bundle with Yahoo taking priority over Gemini.
 */

import {
  FUNDAMENTALS_MAX_QUARTERS,
  fundamentalsPeriod1Iso,
} from "@/lib/fundamentalsHistoryLimits";
import { yahooFinance } from "@/lib/yahooFinanceClient";
import { alignQuarterlyToIncome, hasNearbyQuarterEnd, nearestQuarterSideRow, trimQuarterlyToMax } from "@/lib/quarterlyAlign";
import {
  sortQuarterlyByDateAsc,
  type BalanceSheetAnnual,
  type BalanceSheetQuarter,
  type CashFlowAnnual,
  type CashFlowQuarter,
  type IncomeStatementAnnual,
  type IncomeStatementQuarter,
  type StockAnalysisBundle,
} from "@/lib/stockAnalysisTypes";

export type Fin = {
  date: Date;
  totalRevenue?: number;
  grossProfit?: number;
  operatingExpense?: number;
  netIncome?: number;
  operatingIncome?: number;
  EBITDA?: number;
  dilutedEPS?: number;
  dilutedAverageShares?: number;
  dividendPerShare?: number;
};

export type Cf = {
  date: Date;
  freeCashFlow?: number;
  operatingCashFlow?: number;
  capitalExpenditure?: number;
  investingCashFlow?: number;
  financingCashFlow?: number;
  cashDividendsPaid?: number;
  commonStockRepurchased?: number;
};

export type Bs = {
  date: Date;
  totalAssets?: number;
  totalDebt?: number;
  netDebt?: number;
  stockholdersEquity?: number;
  cashAndCashEquivalents?: number;
  currentAssets?: number;
  currentLiabilities?: number;
  inventory?: number;
  accountsReceivable?: number;
  goodwill?: number;
  longTermDebt?: number;
  capitalLeaseObligations?: number;
  currentCapitalLeaseObligation?: number;
  longTermCapitalLeaseObligation?: number;
};

export type YahooFundamentalsPayload = {
  finA: Fin[];
  finQ: Fin[];
  cfA: Cf[];
  cfQ: Cf[];
  bsA: Bs[];
  bsQ: Bs[];
};

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

import { isPlausibleShareCount } from "@/lib/shareCountSanity";
import {
  mergeNullableFillGaps,
  mergeNullablePreferYahoo,
  mergeScalarFillGaps,
  mergeScalarPreferYahoo,
  pickNum,
} from "@/lib/yahooMergePolicy";

/** Prefer Yahoo aggregate; else sum current + long-term capital lease pieces. */
function yahooCapitalLease(bs: Bs): number | null {
  const total = pickNum(bs.capitalLeaseObligations);
  if (total != null) return total;
  const cur = pickNum(bs.currentCapitalLeaseObligation);
  const ltd = pickNum(bs.longTermCapitalLeaseObligation);
  if (cur == null && ltd == null) return null;
  return (cur ?? 0) + (ltd ?? 0);
}

/**
 * "prefer-yahoo": Yahoo overrides existing values (Gemini-sourced bundles).
 * "fill-gaps": existing values are authoritative (EDGAR-sourced bundles); Yahoo fills holes.
 */
export type YahooMergeMode = "prefer-yahoo" | "fill-gaps";

function indexByDate<T extends { date: Date }>(rows: T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const r of rows) {
    if (!r?.date) continue;
    const d = r.date instanceof Date ? r.date : new Date(r.date as string);
    if (Number.isNaN(d.getTime())) continue;
    m.set(iso(d), r);
  }
  return m;
}

function exactOrNearestYahooQuarter<T extends { date: Date }>(
  dateIso: string,
  byDate: Map<string, T>,
  rows: T[],
): T | null {
  const d = dateIso.slice(0, 10);
  return byDate.get(d) ?? nearestQuarterSideRow(d, rows, (r) => r.date);
}

function indexAnnualByFiscalYear(
  rows: Fin[] | Cf[] | Bs[],
  fyFromRow: (r: { date: Date }) => string,
): Map<string, { date: Date }> {
  const m = new Map<string, { date: Date }>();
  for (const r of rows) {
    if (!r?.date) continue;
    const d = r.date instanceof Date ? r.date : new Date(r.date as string);
    if (Number.isNaN(d.getTime())) continue;
    const fy = fyFromRow({ date: d });
    m.set(fy, r);
  }
  return m;
}

function filterRowsSincePeriod1<T extends { date: Date }>(rows: T[], period1: string): T[] {
  return rows.filter((r) => {
    if (!r?.date) return false;
    const d = r.date instanceof Date ? r.date : new Date(r.date as string);
    if (Number.isNaN(d.getTime())) return false;
    return iso(d) >= period1;
  });
}

export async function fetchYahooFundamentalsPayload(symbol: string): Promise<YahooFundamentalsPayload | null> {
  const sym = symbol.trim().toUpperCase();
  const period2 = new Date().toISOString().slice(0, 10);
  const period1 = fundamentalsPeriod1Iso();

  try {
    const settled = await Promise.allSettled([
      yahooFinance.fundamentalsTimeSeries(sym, { period1, period2, type: "annual", module: "financials" }),
      yahooFinance.fundamentalsTimeSeries(sym, { period1, period2, type: "quarterly", module: "financials" }),
      yahooFinance.fundamentalsTimeSeries(sym, { period1, period2, type: "annual", module: "cash-flow" }),
      yahooFinance.fundamentalsTimeSeries(sym, { period1, period2, type: "quarterly", module: "cash-flow" }),
      yahooFinance.fundamentalsTimeSeries(sym, { period1, period2, type: "annual", module: "balance-sheet" }),
      yahooFinance.fundamentalsTimeSeries(sym, { period1, period2, type: "quarterly", module: "balance-sheet" }),
    ]);
    const rows = settled.map((r) => (r.status === "fulfilled" ? r.value : []));
    if (settled.every((r) => r.status === "rejected")) return null;

    return {
      finA: filterRowsSincePeriod1((rows[0] as Fin[]) ?? [], period1),
      finQ: filterRowsSincePeriod1((rows[1] as Fin[]) ?? [], period1),
      cfA: filterRowsSincePeriod1((rows[2] as Cf[]) ?? [], period1),
      cfQ: filterRowsSincePeriod1((rows[3] as Cf[]) ?? [], period1),
      bsA: filterRowsSincePeriod1((rows[4] as Bs[]) ?? [], period1),
      bsQ: filterRowsSincePeriod1((rows[5] as Bs[]) ?? [], period1),
    };
  } catch {
    return null;
  }
}

/**
 * The merge below only updates annual years that are already there. A company with no filings
 * and no other source has none, so start its years from what Yahoo reports.
 */
function addYahooAnnualYears(bundle: StockAnalysisBundle, payload: YahooFundamentalsPayload, symbol: string): void {
  const keyOf = (r: { date: Date | string }) => {
    const date = iso(new Date(r.date));
    return { date, symbol, fiscalYear: date.slice(0, 4) };
  };
  const has = (...values: unknown[]) => values.some((v) => pickNum(v) != null);
  for (const r of payload.finA) {
    if (!has(r.totalRevenue, r.netIncome)) continue;
    bundle.income.push({ ...keyOf(r), revenue: 0, grossProfit: 0, operatingExpenses: 0, netIncome: 0 });
  }
  for (const r of payload.cfA) {
    if (!has(r.freeCashFlow, r.operatingCashFlow)) continue;
    bundle.cashFlow.push({
      ...keyOf(r), freeCashFlow: 0, operatingCashFlow: null, capitalExpenditure: null,
      investingCashFlow: null, financingCashFlow: null, dividendsPaid: null, stockRepurchase: null,
    });
  }
  for (const r of payload.bsA) {
    if (!has(r.totalAssets, r.stockholdersEquity)) continue;
    bundle.balanceSheet.push({
      ...keyOf(r), totalAssets: null, totalDebt: null, netDebt: null, stockholdersEquity: null,
      cashAndCashEquivalents: null, totalCurrentAssets: null, totalCurrentLiabilities: null, inventory: null,
      accountsReceivable: null, goodwill: null, longTermDebt: null,
    });
  }
  const byYear = (a: { fiscalYear: string }, b: { fiscalYear: string }) => Number(a.fiscalYear) - Number(b.fiscalYear);
  bundle.income.sort(byYear);
  bundle.cashFlow.sort(byYear);
  bundle.balanceSheet.sort(byYear);
}

export function applyYahooFundamentalsToBundle(
  bundle: StockAnalysisBundle,
  payload: YahooFundamentalsPayload,
  mode: YahooMergeMode = "prefer-yahoo",
): void {
  const fillOnly = mode === "fill-gaps";
  const mergeScalar = fillOnly ? mergeScalarFillGaps : mergeScalarPreferYahoo;
  const mergeNullable = fillOnly ? mergeNullableFillGaps : mergeNullablePreferYahoo;
  const mergeOptional = (cur: number | undefined, yahoo: number | null): number | undefined =>
    fillOnly ? (cur ?? yahoo ?? undefined) : (yahoo ?? cur);
  const mergeShares = (cur: number | undefined, yahoo: number | null): number | undefined => {
    if (!fillOnly) return yahoo ?? cur;
    if (cur != null && Number.isFinite(cur) && cur > 0 && isPlausibleShareCount(cur, yahoo)) {
      return cur;
    }
    return yahoo ?? (cur != null && Number.isFinite(cur) && cur > 0 ? cur : undefined);
  };
  const sym = bundle.quote.symbol.trim().toUpperCase();
  const { finA, finQ, cfA, cfQ, bsA, bsQ } = payload;
  if (bundle.income.length === 0 && bundle.cashFlow.length === 0 && bundle.balanceSheet.length === 0) {
    addYahooAnnualYears(bundle, payload, sym);
  }

  const finAByFy = indexAnnualByFiscalYear(finA, ({ date }) => String(date.getUTCFullYear()));
  const cfAByFy = indexAnnualByFiscalYear(cfA, ({ date }) => String(date.getUTCFullYear()));
  const bsAByFy = indexAnnualByFiscalYear(bsA, ({ date }) => String(date.getUTCFullYear()));

  const finQByDate = indexByDate(finQ);
  const cfQByDate = indexByDate(cfQ);
  const bsQByDate = indexByDate(bsQ);

  const symU = sym;

  const mergeFcf = (cur: number, yahoo: unknown, ocf: number | null, capex: number | null): number => {
    if (fillOnly && Number.isFinite(cur) && cur !== 0) return cur;
    const yFcf = pickNum(yahoo);
    if (yFcf != null) return yFcf;
    if (ocf != null && capex != null) return ocf + capex;
    return cur;
  };

  bundle.income = bundle.income.map((row): IncomeStatementAnnual => {
    const fin = finAByFy.get(row.fiscalYear) as Fin | undefined;
    if (!fin) return row;
    const yOi = pickNum(fin.operatingIncome);
    const yEbitda = pickNum(fin.EBITDA);
    const yEps = pickNum(fin.dilutedEPS);
    const yShares = pickNum(fin.dilutedAverageShares);
    return {
      ...row,
      symbol: symU,
      revenue: mergeScalar(row.revenue, fin.totalRevenue),
      grossProfit: mergeScalar(row.grossProfit, fin.grossProfit),
      operatingExpenses: mergeScalar(row.operatingExpenses, fin.operatingExpense),
      netIncome: mergeScalar(row.netIncome, fin.netIncome),
      operatingIncome: mergeOptional(row.operatingIncome, yOi),
      ebitda: mergeOptional(row.ebitda, yEbitda),
      dilutedEps: mergeOptional(row.dilutedEps, yEps),
      dilutedAverageShares: mergeShares(row.dilutedAverageShares, yShares),
    };
  });

  bundle.cashFlow = bundle.cashFlow.map((row): CashFlowAnnual => {
    const cf = cfAByFy.get(row.fiscalYear) as Cf | undefined;
    if (!cf) return row;
    const ocf = mergeNullable(row.operatingCashFlow, cf.operatingCashFlow);
    const capex = mergeNullable(row.capitalExpenditure, cf.capitalExpenditure);
    const fcf = mergeFcf(row.freeCashFlow, cf.freeCashFlow, ocf, capex);
    return {
      ...row,
      symbol: symU,
      freeCashFlow: fcf,
      operatingCashFlow: ocf,
      capitalExpenditure: capex,
      investingCashFlow: mergeNullable(row.investingCashFlow, cf.investingCashFlow),
      financingCashFlow: mergeNullable(row.financingCashFlow, cf.financingCashFlow),
      dividendsPaid: mergeNullable(row.dividendsPaid, cf.cashDividendsPaid),
      stockRepurchase: mergeNullable(row.stockRepurchase, cf.commonStockRepurchased),
    };
  });

  bundle.balanceSheet = bundle.balanceSheet.map((row): BalanceSheetAnnual => {
    const bs = bsAByFy.get(row.fiscalYear) as Bs | undefined;
    if (!bs) return row;
    return {
      ...row,
      symbol: symU,
      totalAssets: mergeNullable(row.totalAssets, bs.totalAssets),
      totalDebt: mergeNullable(row.totalDebt, bs.totalDebt),
      netDebt: mergeNullable(row.netDebt, bs.netDebt),
      stockholdersEquity: mergeNullable(row.stockholdersEquity, bs.stockholdersEquity),
      cashAndCashEquivalents: mergeNullable(row.cashAndCashEquivalents, bs.cashAndCashEquivalents),
      totalCurrentAssets: mergeNullable(row.totalCurrentAssets, bs.currentAssets),
      totalCurrentLiabilities: mergeNullable(row.totalCurrentLiabilities, bs.currentLiabilities),
      inventory: mergeNullable(row.inventory, bs.inventory),
      accountsReceivable: mergeNullable(row.accountsReceivable, bs.accountsReceivable),
      goodwill: mergeNullable(row.goodwill, bs.goodwill),
      longTermDebt: mergeNullable(row.longTermDebt, bs.longTermDebt),
      capitalLeaseObligations: mergeNullable(row.capitalLeaseObligations ?? null, yahooCapitalLease(bs)),
    };
  });

  const quarterEndsSeen = new Set(bundle.incomeQuarterly.map((r) => r.date.slice(0, 10)));
  const yahooOnlyQuarters: IncomeStatementQuarter[] = [];
  for (const fin of finQ) {
    const d = iso(fin.date);
    if (quarterEndsSeen.has(d) || hasNearbyQuarterEnd(d, bundle.incomeQuarterly)) continue;
    const rev = pickNum(fin.totalRevenue);
    const gp = pickNum(fin.grossProfit);
    const ni = pickNum(fin.netIncome);
    const oi = pickNum(fin.operatingIncome);
    if (rev == null && gp == null && ni == null && oi == null) continue;
    yahooOnlyQuarters.push({
      date: d,
      symbol: symU,
      revenue: rev ?? 0,
      grossProfit: gp ?? 0,
      operatingExpenses: pickNum(fin.operatingExpense) ?? 0,
      netIncome: ni ?? 0,
      operatingIncome: oi ?? undefined,
      ebitda: pickNum(fin.EBITDA) ?? undefined,
      dilutedEps: pickNum(fin.dilutedEPS) ?? undefined,
      dilutedAverageShares: pickNum(fin.dilutedAverageShares) ?? undefined,
    });
    quarterEndsSeen.add(d);
  }

  if (yahooOnlyQuarters.length > 0) {
    bundle.incomeQuarterly = trimQuarterlyToMax(
      sortQuarterlyByDateAsc([...bundle.incomeQuarterly, ...yahooOnlyQuarters]),
      FUNDAMENTALS_MAX_QUARTERS,
    );
    const aligned = alignQuarterlyToIncome(
      symU,
      bundle.incomeQuarterly,
      bundle.cashFlowQuarterly,
      bundle.balanceSheetQuarterly,
      bundle.dividendQuarterly,
    );
    bundle.cashFlowQuarterly = aligned.cashFlowQuarterly;
    bundle.balanceSheetQuarterly = aligned.balanceSheetQuarterly;
    bundle.dividendQuarterly = aligned.dividendQuarterly;
  } else {
    bundle.incomeQuarterly = sortQuarterlyByDateAsc(bundle.incomeQuarterly);
  }

  bundle.incomeQuarterly = bundle.incomeQuarterly.map((row): IncomeStatementQuarter => {
    const d = row.date.slice(0, 10);
    const fin = exactOrNearestYahooQuarter(d, finQByDate, finQ) as Fin | null;
    if (!fin) return row;
    const yOi = pickNum(fin.operatingIncome);
    const yEbitda = pickNum(fin.EBITDA);
    const yEps = pickNum(fin.dilutedEPS);
    const yShares = pickNum(fin.dilutedAverageShares);
    return {
      ...row,
      symbol: symU,
      revenue: mergeScalar(row.revenue, fin.totalRevenue),
      grossProfit: mergeScalar(row.grossProfit, fin.grossProfit),
      operatingExpenses: mergeScalar(row.operatingExpenses, fin.operatingExpense),
      netIncome: mergeScalar(row.netIncome, fin.netIncome),
      operatingIncome: mergeOptional(row.operatingIncome, yOi),
      ebitda: mergeOptional(row.ebitda, yEbitda),
      dilutedEps: mergeOptional(row.dilutedEps, yEps),
      dilutedAverageShares: mergeShares(row.dilutedAverageShares, yShares),
    };
  });

  bundle.cashFlowQuarterly = bundle.cashFlowQuarterly.map((row): CashFlowQuarter => {
    const d = row.date.slice(0, 10);
    const cf = exactOrNearestYahooQuarter(d, cfQByDate, cfQ) as Cf | null;
    if (!cf) return row;
    const ocf = mergeNullable(row.operatingCashFlow, cf.operatingCashFlow);
    const capex = mergeNullable(row.capitalExpenditure, cf.capitalExpenditure);
    const fcf = mergeFcf(row.freeCashFlow, cf.freeCashFlow, ocf, capex);
    return {
      ...row,
      symbol: symU,
      freeCashFlow: fcf,
      operatingCashFlow: ocf,
      capitalExpenditure: capex,
      investingCashFlow: mergeNullable(row.investingCashFlow, cf.investingCashFlow),
      financingCashFlow: mergeNullable(row.financingCashFlow, cf.financingCashFlow),
      dividendsPaid: mergeNullable(row.dividendsPaid, cf.cashDividendsPaid),
      stockRepurchase: mergeNullable(row.stockRepurchase, cf.commonStockRepurchased),
    };
  });

  bundle.balanceSheetQuarterly = bundle.balanceSheetQuarterly.map((row): BalanceSheetQuarter => {
    const d = row.date.slice(0, 10);
    const bs = exactOrNearestYahooQuarter(d, bsQByDate, bsQ) as Bs | null;
    if (!bs) return row;
    return {
      ...row,
      symbol: symU,
      totalAssets: mergeNullable(row.totalAssets, bs.totalAssets),
      totalDebt: mergeNullable(row.totalDebt, bs.totalDebt),
      netDebt: mergeNullable(row.netDebt, bs.netDebt),
      stockholdersEquity: mergeNullable(row.stockholdersEquity, bs.stockholdersEquity),
      cashAndCashEquivalents: mergeNullable(row.cashAndCashEquivalents, bs.cashAndCashEquivalents),
      totalCurrentAssets: mergeNullable(row.totalCurrentAssets, bs.currentAssets),
      totalCurrentLiabilities: mergeNullable(row.totalCurrentLiabilities, bs.currentLiabilities),
      inventory: mergeNullable(row.inventory, bs.inventory),
      accountsReceivable: mergeNullable(row.accountsReceivable, bs.accountsReceivable),
      goodwill: mergeNullable(row.goodwill, bs.goodwill),
      longTermDebt: mergeNullable(row.longTermDebt, bs.longTermDebt),
      capitalLeaseObligations: mergeNullable(row.capitalLeaseObligations ?? null, yahooCapitalLease(bs)),
    };
  });

  bundle.dividendQuarterly = bundle.dividendQuarterly.map((p) => {
    if (fillOnly && p.dividendPerShare != null) return p;
    const fin = exactOrNearestYahooQuarter(p.date.slice(0, 10), finQByDate, finQ) as Fin | null;
    if (!fin) return p;
    const dps = pickNum(fin.dividendPerShare);
    if (dps == null) return p;
    return { ...p, dividendPerShare: dps };
  });
}

export async function enrichBundleFundamentalsFromYahoo(bundle: StockAnalysisBundle): Promise<void> {
  const sym = bundle.quote.symbol.trim().toUpperCase();
  const payload = await fetchYahooFundamentalsPayload(sym);
  if (payload) applyYahooFundamentalsToBundle(bundle, payload);
}
