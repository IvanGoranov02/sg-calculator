"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

export type { ChartTimeRange, FundamentalsFreq } from "@/lib/stockPeriodCore";
export {
  annualDataYearBounds,
  annualDisplayFiscalYears,
  filterAnnualRowsByPeriod,
  filterDividendQuarterlyByPeriod,
  filterQuarterlyChartRowsByPeriod,
  maxAnnualFiscalYearFromBundle,
  quarterlyDataYearBounds,
  quarterlyFilterYearBounds,
  quarterlyPeriodEndInRange,
} from "@/lib/stockPeriodCore";

import type { ChartTimeRange, FundamentalsFreq } from "@/lib/stockPeriodCore";

type PeriodContextValue = {
  timeRange: ChartTimeRange;
  setTimeRange: Dispatch<SetStateAction<ChartTimeRange>>;
  freq: FundamentalsFreq;
  setFreq: Dispatch<SetStateAction<FundamentalsFreq>>;
  customFromYear: number | null;
  setCustomFromYear: Dispatch<SetStateAction<number | null>>;
  customToYear: number | null;
  setCustomToYear: Dispatch<SetStateAction<number | null>>;
};

const StockAnalysisPeriodContext = createContext<PeriodContextValue | null>(null);

export function StockAnalysisPeriodProvider({
  children,
  initialFreq = "quarterly",
}: {
  children: ReactNode;
  /** Annual for companies with only a few quarters on record (foreign filers), so the first view is not mostly empty. */
  initialFreq?: FundamentalsFreq;
}) {
  // Every stored year by default: the longest view a company has.
  const [timeRange, setTimeRange] = useState<ChartTimeRange>("all");
  const [freq, setFreq] = useState<FundamentalsFreq>(initialFreq);
  const [customFromYear, setCustomFromYear] = useState<number | null>(null);
  const [customToYear, setCustomToYear] = useState<number | null>(null);

  const value = useMemo<PeriodContextValue>(
    () => ({
      timeRange,
      setTimeRange,
      freq,
      setFreq,
      customFromYear,
      setCustomFromYear,
      customToYear,
      setCustomToYear,
    }),
    [timeRange, freq, customFromYear, customToYear],
  );

  return (
    <StockAnalysisPeriodContext.Provider value={value}>{children}</StockAnalysisPeriodContext.Provider>
  );
}

export function useStockAnalysisPeriod(): PeriodContextValue {
  const ctx = useContext(StockAnalysisPeriodContext);
  if (!ctx) {
    throw new Error("useStockAnalysisPeriod must be used within StockAnalysisPeriodProvider");
  }
  return ctx;
}
