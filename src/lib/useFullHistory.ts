"use client";

import { useEffect, useMemo, useState } from "react";

import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";

type History = Pick<
  StockAnalysisBundle,
  "income" | "cashFlow" | "balanceSheet" | "incomeQuarterly" | "cashFlowQuarterly" | "balanceSheetQuarterly"
> & { currency: string };

/** One answer per company per visit; the history changes a few times a year. */
const cache = new Map<string, Promise<History | null>>();

function fetchHistory(symbol: string): Promise<History | null> {
  let hit = cache.get(symbol);
  if (!hit) {
    hit = fetch(`/api/stock-history?ticker=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: (History & { available?: boolean }) | null) => (j?.available ? j : null))
      .catch(() => null);
    cache.set(symbol, hit);
    // A failed answer is not kept: the next try asks again.
    void hit.then((h) => {
      if (!h) cache.delete(symbol);
    });
  }
  return hit;
}

const DAY_MS = 86_400_000;

/** The page's rows win; older (or missing) periods come from the history. */
function mergeAnnual<T extends { fiscalYear: string }>(page: T[], older: T[]): T[] {
  const have = new Set(page.map((r) => r.fiscalYear));
  return [...older.filter((r) => !have.has(r.fiscalYear)), ...page].sort((a, b) => Number(a.fiscalYear) - Number(b.fiscalYear));
}

function mergeQuarterly<T extends { date: string }>(page: T[], older: T[]): T[] {
  const ends = page.map((r) => Date.parse(r.date.slice(0, 10)));
  // The same quarter may be dated a few days apart by different sources.
  const known = (d: string) => ends.some((e) => Math.abs(e - Date.parse(d.slice(0, 10))) <= 20 * DAY_MS);
  return [...older.filter((r) => !known(r.date)), ...page].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The bundle with every stored year and quarter added when `enabled` (the "all years" or a
 * custom range is chosen). Only merged when the history is in the page's currency, so a
 * period is never shown in two different units.
 */
export function useFullHistory(bundle: StockAnalysisBundle, symbol: string, enabled: boolean) {
  const [history, setHistory] = useState<{ symbol: string; data: History | null } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchHistory(symbol).then((data) => {
      if (alive) setHistory({ symbol, data });
    });
    return () => {
      alive = false;
    };
  }, [enabled, symbol]);

  const loading = enabled && history?.symbol !== symbol;
  const merged = useMemo(() => {
    const h = history?.symbol === symbol ? history.data : null;
    if (!enabled || !h) return bundle;
    if ((h.currency || "").toUpperCase() !== (bundle.investor.currency || "").toUpperCase()) return bundle;
    return {
      ...bundle,
      income: mergeAnnual(bundle.income, h.income),
      cashFlow: mergeAnnual(bundle.cashFlow, h.cashFlow),
      balanceSheet: mergeAnnual(bundle.balanceSheet, h.balanceSheet),
      incomeQuarterly: mergeQuarterly(bundle.incomeQuarterly, h.incomeQuarterly),
      cashFlowQuarterly: mergeQuarterly(bundle.cashFlowQuarterly, h.cashFlowQuarterly),
      balanceSheetQuarterly: mergeQuarterly(bundle.balanceSheetQuarterly, h.balanceSheetQuarterly),
    };
  }, [bundle, enabled, history, symbol]);

  return { bundle: merged, loading };
}
