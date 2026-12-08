import { safePct, safeRatio } from "@/lib/annualTables";
import { dedupeQuarterlyIncome, nearestQuarterSideRow } from "@/lib/quarterlyAlign";
import { isEmptyIncomeStatementCore, type BankPeriod, type StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import { sortIncomeByYearAsc, sortQuarterlyByDateAsc } from "@/lib/stockAnalysisTypes";

/** ISO date (period end) for filtering; stripped before passing to Recharts. Annual rows also carry `fiscalYear`. */
export type FundamentalsChartRow = Record<string, unknown> & { periodEnd?: string; fiscalYear?: string };

export function rowsForCharts(
  rows: FundamentalsChartRow[],
  opts?: { keepPeriodEnd?: boolean },
): Record<string, unknown>[] {
  return rows.map((r) => {
    const { fiscalYear: _fy, ...rest } = r;
    if (opts?.keepPeriodEnd) return rest;
    const { periodEnd: _p, ...withoutPeriod } = rest;
    return withoutPeriod;
  });
}

/** Month+year labels collide within the same calendar month (e.g. Apr 20 & Apr 26 → both "Apr 26"). */
export function disambiguateQuarterlyChartLabels(
  periodEnds: string[],
  formatPeriod: (dateIso: string) => string,
  locale: string,
): string[] {
  const base = periodEnds.map((iso) => formatPeriod(iso));
  const counts = new Map<string, number>();
  for (const label of base) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return periodEnds.map((iso, i) => {
    const label = base[i]!;
    if ((counts.get(label) ?? 0) <= 1) return label;
    const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
    return d.toLocaleDateString(locale === "bg" ? "bg-BG" : "en-US", {
      month: "short",
      day: "numeric",
      year: "2-digit",
    });
  });
}

function sideRowByIncomeDate<T extends { date: string }>(
  incomeDateIso: string,
  byExact: Map<string, T>,
  rows: T[],
): T | undefined {
  const d = incomeDateIso.slice(0, 10);
  return byExact.get(d) ?? nearestQuarterSideRow(d, rows, (r) => r.date) ?? undefined;
}

function isStubIncome(r: {
  revenue: number;
  netIncome: number;
  grossProfit: number;
  operatingIncome?: number;
}): boolean {
  return isEmptyIncomeStatementCore(r);
}

/** Bank lines and the ratios built on them, for one chart row (empty object for non-banks). */
function bankChartFields(
  bank: BankPeriod | undefined,
  revenue: number,
  bs: { stockholdersEquity: number | null; totalAssets: number | null } | undefined,
): Record<string, number | null> {
  if (!bank) return {};
  const { netInterestIncome: nii, nonInterestIncome, nonInterestExpense, provisionForCreditLosses, deposits, loans } = bank;
  return {
    netInterestIncome: nii,
    nonInterestIncome,
    nonInterestExpense,
    provisionForCreditLosses,
    deposits,
    loans,
    // Cost to earn one unit of revenue; lower is better.
    efficiencyRatio: nonInterestExpense != null && revenue > 0 ? safePct(nonInterestExpense, revenue) : null,
    loanToDeposit: loans != null && deposits != null && deposits > 0 ? safePct(loans, deposits) : null,
    equityToAssets:
      bs?.stockholdersEquity != null && bs.totalAssets != null && bs.totalAssets > 0
        ? safePct(bs.stockholdersEquity, bs.totalAssets)
        : null,
    niiShare: nii != null && revenue > 0 ? safePct(nii, revenue) : null,
  };
}

function nearestBank(rows: BankPeriod[] | undefined, dateIso: string): BankPeriod | undefined {
  if (!rows?.length) return undefined;
  const t = Date.parse(dateIso.slice(0, 10));
  let best: BankPeriod | undefined;
  let gap = 11 * 86_400_000;
  for (const r of rows) {
    const g = Math.abs(Date.parse(r.date.slice(0, 10)) - t);
    if (g < gap) {
      best = r;
      gap = g;
    }
  }
  return best;
}

export function buildAnnualChartRows(
  bundle: StockAnalysisBundle,
  formatYear: (fy: string) => string,
): FundamentalsChartRow[] {
  const inc = sortIncomeByYearAsc(bundle.income).filter((r) => !isStubIncome(r));
  const cfMap = new Map(bundle.cashFlow.map((c) => [c.fiscalYear, c]));
  const bsMap = new Map(bundle.balanceSheet.map((b) => [b.fiscalYear, b]));
  return inc.map((r) => {
    const cf = cfMap.get(r.fiscalYear);
    const bs = bsMap.get(r.fiscalYear);
    const rev = r.revenue;
    const ebitda = r.ebitda ?? null;
    return {
      label: formatYear(r.fiscalYear),
      fiscalYear: r.fiscalYear,
      periodEnd: r.date.slice(0, 10),
      revenue: r.revenue,
      netIncome: r.netIncome,
      operatingIncome: r.operatingIncome ?? null,
      grossProfit: r.grossProfit,
      operatingExpenses: r.operatingExpenses,
      ebitda,
      grossMargin: safePct(r.grossProfit, rev),
      operatingMargin: r.operatingIncome != null ? safePct(r.operatingIncome, rev) : null,
      netMargin: safePct(r.netIncome, rev),
      ebitdaMargin: ebitda != null && rev !== 0 ? safePct(ebitda, rev) : null,
      ocfMargin:
        cf?.operatingCashFlow != null && rev !== 0 ? safePct(cf.operatingCashFlow, rev) : null,
      ocf: cf?.operatingCashFlow ?? null,
      fcf: cf?.freeCashFlow ?? null,
      capex: cf?.capitalExpenditure ?? null,
      investCf: cf?.investingCashFlow ?? null,
      financeCf: cf?.financingCashFlow ?? null,
      dividendsPaid: cf?.dividendsPaid ?? null,
      stockRepurchase: cf?.stockRepurchase ?? null,
      dividendsPaidPos: cf?.dividendsPaid != null ? Math.abs(cf.dividendsPaid) : null,
      stockRepurchasePos: cf?.stockRepurchase != null ? Math.abs(cf.stockRepurchase) : null,
      totalAssets: bs?.totalAssets ?? null,
      totalDebt: bs?.totalDebt ?? null,
      equity: bs?.stockholdersEquity ?? null,
      cash: bs?.cashAndCashEquivalents ?? null,
      netDebt: bs?.netDebt ?? null,
      capitalLease: bs?.capitalLeaseObligations ?? null,
      currentRatio: safeRatio(bs?.totalCurrentAssets ?? null, bs?.totalCurrentLiabilities ?? null),
      quickRatio: safeRatio(
        bs?.totalCurrentAssets != null && bs?.inventory != null
          ? bs.totalCurrentAssets - bs.inventory
          : null,
        bs?.totalCurrentLiabilities ?? null,
      ),
      debtPctCapital:
        bs?.totalDebt != null && bs?.stockholdersEquity != null
          ? (() => {
              const td = bs.totalDebt;
              const eq = bs.stockholdersEquity;
              const cap = td + eq;
              return cap !== 0 && Number.isFinite(cap) ? safePct(td, cap) : null;
            })()
          : null,
      capexIntensity:
        cf?.capitalExpenditure != null && rev !== 0
          ? safePct(Math.abs(cf.capitalExpenditure), rev)
          : null,
      roe:
        bs?.stockholdersEquity != null && bs.stockholdersEquity !== 0
          ? safePct(r.netIncome, bs.stockholdersEquity)
          : null,
      roa: bs?.totalAssets != null && bs.totalAssets !== 0 ? safePct(r.netIncome, bs.totalAssets) : null,
      fcfMargin: cf != null && rev !== 0 ? safePct(cf.freeCashFlow, rev) : null,
      dilutedEps: r.dilutedEps ?? null,
      dilutedShares: r.dilutedAverageShares ?? null,
      ...bankChartFields(nearestBank(bundle.bank?.annual, r.date), rev, bs),
    };
  });
}

export function buildQuarterlyChartRows(
  bundle: StockAnalysisBundle,
  formatPeriod: (dateIso: string) => string,
  locale = "en-US",
  /** Longer name for the tooltip ("Q3 2026"). */
  formatTitle?: (dateIso: string) => string,
): FundamentalsChartRow[] {
  const inc = dedupeQuarterlyIncome(
    sortQuarterlyByDateAsc(bundle.incomeQuarterly).filter((r) => !isStubIncome(r)),
  );
  const periodEnds = inc.map((r) => r.date.slice(0, 10));
  const labels = disambiguateQuarterlyChartLabels(periodEnds, formatPeriod, locale);
  const cfRows = bundle.cashFlowQuarterly;
  const bsRows = bundle.balanceSheetQuarterly;
  const cfByDate = new Map(cfRows.map((c) => [c.date.slice(0, 10), c]));
  const bsByDate = new Map(bsRows.map((b) => [b.date.slice(0, 10), b]));
  return inc.map((r, i) => {
    const d = periodEnds[i]!;
    // Announced quarter, report not filed yet: only revenue and net income are known; cash flow
    // and balance sheet rows for it are placeholders, so they are not drawn.
    const prelim = r.prelim === true;
    const cf = prelim ? undefined : sideRowByIncomeDate(d, cfByDate, cfRows);
    const bs = prelim ? undefined : sideRowByIncomeDate(d, bsByDate, bsRows);
    const rev = r.revenue;
    const ebitda = r.ebitda ?? null;
    return {
      label: labels[i]!,
      ...(formatTitle ? { periodTitle: formatTitle(d) } : {}),
      periodEnd: d,
      revenue: r.revenue,
      netIncome: r.netIncome,
      operatingIncome: r.operatingIncome ?? null,
      grossProfit: prelim ? null : r.grossProfit,
      operatingExpenses: prelim ? null : r.operatingExpenses,
      ebitda,
      grossMargin: prelim ? null : safePct(r.grossProfit, rev),
      operatingMargin: r.operatingIncome != null ? safePct(r.operatingIncome, rev) : null,
      netMargin: safePct(r.netIncome, rev),
      ebitdaMargin: ebitda != null && rev !== 0 ? safePct(ebitda, rev) : null,
      ocfMargin:
        cf?.operatingCashFlow != null && rev !== 0 ? safePct(cf.operatingCashFlow, rev) : null,
      ocf: cf?.operatingCashFlow ?? null,
      fcf: cf?.freeCashFlow ?? null,
      capex: cf?.capitalExpenditure ?? null,
      investCf: cf?.investingCashFlow ?? null,
      financeCf: cf?.financingCashFlow ?? null,
      dividendsPaid: cf?.dividendsPaid ?? null,
      stockRepurchase: cf?.stockRepurchase ?? null,
      dividendsPaidPos: cf?.dividendsPaid != null ? Math.abs(cf.dividendsPaid) : null,
      stockRepurchasePos: cf?.stockRepurchase != null ? Math.abs(cf.stockRepurchase) : null,
      totalAssets: bs?.totalAssets ?? null,
      totalDebt: bs?.totalDebt ?? null,
      equity: bs?.stockholdersEquity ?? null,
      cash: bs?.cashAndCashEquivalents ?? null,
      netDebt: bs?.netDebt ?? null,
      capitalLease: bs?.capitalLeaseObligations ?? null,
      currentRatio: safeRatio(bs?.totalCurrentAssets ?? null, bs?.totalCurrentLiabilities ?? null),
      quickRatio: safeRatio(
        bs?.totalCurrentAssets != null && bs?.inventory != null
          ? bs.totalCurrentAssets - bs.inventory
          : null,
        bs?.totalCurrentLiabilities ?? null,
      ),
      debtPctCapital:
        bs?.totalDebt != null && bs?.stockholdersEquity != null
          ? (() => {
              const td = bs.totalDebt;
              const eq = bs.stockholdersEquity;
              const cap = td + eq;
              return cap !== 0 && Number.isFinite(cap) ? safePct(td, cap) : null;
            })()
          : null,
      capexIntensity:
        cf?.capitalExpenditure != null && rev !== 0
          ? safePct(Math.abs(cf.capitalExpenditure), rev)
          : null,
      roe:
        bs?.stockholdersEquity != null && bs.stockholdersEquity !== 0
          ? safePct(r.netIncome, bs.stockholdersEquity)
          : null,
      roa: bs?.totalAssets != null && bs.totalAssets !== 0 ? safePct(r.netIncome, bs.totalAssets) : null,
      fcfMargin: cf != null && rev !== 0 ? safePct(cf.freeCashFlow, rev) : null,
      dilutedEps: r.dilutedEps ?? null,
      dilutedShares: r.dilutedAverageShares ?? null,
      ...bankChartFields(nearestBank(bundle.bank?.quarterly, d), rev, bs),
    };
  });
}

export function pctPop(prevRaw: unknown, currRaw: unknown): number | null {
  const prev = Number(prevRaw);
  const curr = Number(currRaw);
  if (!Number.isFinite(prev) || !Number.isFinite(curr) || prev === 0) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

export function enrichPopGrowth(rows: FundamentalsChartRow[]): FundamentalsChartRow[] {
  return rows.map((row, i) => {
    const base = { ...row } as FundamentalsChartRow;
    if (i === 0) {
      base.revPopGrowth = null;
      base.niPopGrowth = null;
      base.grossPopGrowth = null;
      base.ocfPopGrowth = null;
      base.fcfPopGrowth = null;
      base.ebitdaPopGrowth = null;
      base.dilutedEpsPopGrowth = null;
      base.operatingIncomePopGrowth = null;
      base.opexPopGrowth = null;
      return base;
    }
    const prev = rows[i - 1]!;
    const rev = Number(base.revenue);
    const prevRev = Number(prev.revenue);
    const ni = Number(base.netIncome);
    const prevNi = Number(prev.netIncome);
    base.revPopGrowth =
      Number.isFinite(rev) && Number.isFinite(prevRev) && prevRev !== 0
        ? ((rev - prevRev) / prevRev) * 100
        : null;
    base.niPopGrowth =
      Number.isFinite(ni) && Number.isFinite(prevNi) && prevNi !== 0
        ? ((ni - prevNi) / prevNi) * 100
        : null;
    base.grossPopGrowth = pctPop(prev.grossProfit, base.grossProfit);
    base.ocfPopGrowth = pctPop(prev.ocf, base.ocf);
    base.fcfPopGrowth = pctPop(prev.fcf, base.fcf);
    base.ebitdaPopGrowth = pctPop(prev.ebitda, base.ebitda);
    base.dilutedEpsPopGrowth = pctPop(prev.dilutedEps, base.dilutedEps);
    base.operatingIncomePopGrowth = pctPop(prev.operatingIncome, base.operatingIncome);
    base.opexPopGrowth = pctPop(prev.operatingExpenses, base.operatingExpenses);
    return base;
  });
}
