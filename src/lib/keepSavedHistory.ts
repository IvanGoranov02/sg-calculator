import { trimBundleToFundamentalsWindow } from "@/lib/fundamentalsHistoryLimits";
import { nearestQuarterSideRow } from "@/lib/quarterlyAlign";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";

type Row = { date: string; fiscalYear?: string; prelim?: boolean };
const SERIES = ["income", "cashFlow", "balanceSheet", "incomeQuarterly", "cashFlowQuarterly", "balanceSheetQuarterly", "dividendQuarterly"] as const;

/** In these rows a missing number is null, undefined or 0. */
const missing = (v: unknown) => v == null || v === 0;

function match(row: Row, rows: Row[]): Row | null {
  if (row.fiscalYear) return rows.find((r) => r.fiscalYear === row.fiscalYear) ?? null;
  return nearestQuarterSideRow(row.date, rows, (r) => r.date);
}

function fillRow(row: Row, from: Row | null): Row {
  if (!from || from.prelim) return row;
  const out: Record<string, unknown> = { ...row };
  for (const [k, v] of Object.entries(from)) if (typeof v === "number" && v !== 0 && missing(out[k])) out[k] = v;
  return out as Row;
}

/** `main` with its missing numbers and missing periods taken from `extra`. */
function mergeRows(main: Row[], extra: Row[]): Row[] {
  return [...main.map((r) => fillRow(r, match(r, extra))), ...extra.filter((r) => !match(r, main))];
}

/** After a split or a change of reporting currency the old numbers do not fit next to the new ones. */
function comparable(fresh: StockAnalysisBundle, saved: StockAnalysisBundle, tolerance: number): boolean {
  for (const now of [...fresh.income].reverse()) {
    const before = saved.income.find((r) => r.fiscalYear === now.fiscalYear);
    if (!before || !before.revenue || !now.revenue) continue;
    const near = (a?: number, b?: number) => !a || !b || (a / b > 1 / (1 + tolerance) && a / b < 1 + tolerance);
    return near(now.revenue, before.revenue) && near(now.dilutedAverageShares, before.dilutedAverageShares);
  }
  return fresh.income.length === 0;
}

/**
 * A new fetch must never show less than what was already saved: a source may be down, or return a
 * shorter history. Periods and numbers missing from `fresh` are taken from `saved`. With
 * `savedWins` the saved numbers also stay where both have one. Mutates `fresh`.
 */
export function keepSavedHistory(fresh: StockAnalysisBundle, saved: StockAnalysisBundle, { savedWins = false, tolerance = 0.5 } = {}): boolean {
  if (!saved.income?.length && !saved.incomeQuarterly?.length) return false;
  if (!comparable(fresh, saved, tolerance)) return false;
  for (const key of SERIES) {
    const now = (fresh[key] ?? []) as Row[];
    const before = (saved[key] ?? []) as Row[];
    (fresh as Record<string, unknown>)[key] = savedWins ? mergeRows(before, now) : mergeRows(now, before);
  }
  fresh.bank ??= saved.bank;
  fresh.segments ??= saved.segments;
  trimBundleToFundamentalsWindow(fresh);
  return true;
}
