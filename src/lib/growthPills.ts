/** Multi-horizon growth percentages for chart pill badges (1Y / 2Y / 3Y). */

export type GrowthPills = {
  oneYear: number | null;
  twoYear: number | null;
  threeYear: number | null;
  /**
   * When set, these are shown instead of 1Y / 2Y / 3Y: one pill per horizon the history reaches
   * (1 year as a plain change, longer ones as the average yearly growth).
   */
  horizons?: HorizonPill[];
};

export type HorizonPill = { years: number; pct: number | null };

/** Horizons of the fundamentals and price pills; each appears only once the history covers it. */
export const GROWTH_HORIZONS = [1, 3, 5, 10, 20] as const;

const EMPTY_PILLS: GrowthPills = {
  oneYear: null,
  twoYear: null,
  threeYear: null,
};

/** Share-count metrics: decreasing shares is positive (green), increasing is negative (red). */
const SHARE_COUNT_GROWTH_KEYS = new Set([
  "dilutedShares",
  "dilutedAverageShares",
  "sharesOutstanding",
  "weightedAverageShares",
]);

export function isShareCountGrowthKey(key: string): boolean {
  return SHARE_COUNT_GROWTH_KEYS.has(key);
}

/** Whether a growth pill percentage should render with positive (green) styling. */
export function growthPillColorPositive(pct: number, invertColors = false): boolean {
  return invertColors ? pct <= 0 : pct >= 0;
}

function cagr(start: number, endVal: number, years: number): number | null {
  if (start <= 0 || endVal < 0 || !Number.isFinite(start) || !Number.isFinite(endVal) || years <= 0) {
    return null;
  }
  return (Math.pow(endVal / start, 1 / years) - 1) * 100;
}

/**
 * Compares the latest finite value to 1/2/3 years earlier.
 * `periodsPerYear` is 1 for annual rows, 4 for quarterly rows, ~252 for daily price bars.
 */
export function computeGrowthPills(values: (number | null)[], periodsPerYear: number): GrowthPills {
  if (!Number.isFinite(periodsPerYear) || periodsPerYear <= 0) return EMPTY_PILLS;

  let last = -1;
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i];
    if (v != null && Number.isFinite(v)) {
      last = i;
      break;
    }
  }
  if (last < 0) return EMPTY_PILLS;

  const end = values[last] as number;

  function startVal(periodsBack: number): number | null {
    const idx = last - periodsBack;
    if (idx < 0) return null;
    const v = values[idx];
    if (v == null || !Number.isFinite(v)) return null;
    return v;
  }

  const oneYearBack = periodsPerYear;
  const oneYear = (() => {
    const s = startVal(oneYearBack);
    if (s == null || s === 0) return null;
    return ((end - s) / Math.abs(s)) * 100;
  })();

  const twoYear = (() => {
    const s = startVal(2 * periodsPerYear);
    return s != null && s > 0 && end >= 0 ? cagr(s, end, 2) : null;
  })();

  const threeYear = (() => {
    const s = startVal(3 * periodsPerYear);
    return s != null && s > 0 && end >= 0 ? cagr(s, end, 3) : null;
  })();

  return { oneYear, twoYear, threeYear };
}

export type PriceHorizonCagr = {
  fiveYear: number | null;
  tenYear: number | null;
};

const EMPTY_HORIZONS: PriceHorizonCagr = {
  fiveYear: null,
  tenYear: null,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
/**
 * Anniversary can land on a weekend or holiday. History that reaches within this
 * window still counts as covering that horizon.
 */
const COVERAGE_SLACK_DAYS = 14;

type DatedClose = { date: string; close: number };

function utcNoonMs(iso: string): number {
  return Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
}

function shiftYears(ms: number, years: number): number {
  const d = new Date(ms);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.getTime();
}

/**
 * Annualized 5Y / 10Y price change (CAGR), same reading as the 2Y / 3Y growth pills.
 * A horizon is null when daily history does not reach about that many years back,
 * or when no close sits near that anniversary. Callers should omit null horizons.
 */
export function computePriceHorizonCagr(bars: DatedClose[]): PriceHorizonCagr {
  const points = bars
    .map((bar) => ({ ms: utcNoonMs(bar.date), close: bar.close }))
    .filter((bar) => Number.isFinite(bar.ms) && Number.isFinite(bar.close) && bar.close > 0)
    .sort((a, b) => a.ms - b.ms);
  if (points.length < 2) return EMPTY_HORIZONS;

  const end = points[points.length - 1]!;
  const slack = COVERAGE_SLACK_DAYS * MS_PER_DAY;

  function horizon(years: number): number | null {
    const target = shiftYears(end.ms, -years);
    if (points[0]!.ms > target + slack) return null;

    let onOrBefore: { ms: number; close: number } | null = null;
    let after: { ms: number; close: number } | null = null;
    for (const point of points) {
      if (point.ms <= target) {
        if (target - point.ms <= slack) onOrBefore = point;
        continue;
      }
      if (point.ms - target <= slack) after = point;
      break;
    }

    const start = onOrBefore ?? after;
    if (!start) return null;
    return cagr(start.close, end.close, years);
  }

  return { fiveYear: horizon(5), tenYear: horizon(10) };
}

export function extractSeriesValues(
  rows: Record<string, unknown>[],
  key: string,
): (number | null)[] {
  return rows.map((row) => {
    const v = row[key];
    if (v == null) return null;
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : null;
  });
}

function rowTime(row: Record<string, unknown>): number | null {
  const pe = typeof row.periodEnd === "string" ? row.periodEnd : typeof row.date === "string" ? row.date : null;
  if (!pe || pe.length < 10) return null;
  const ms = utcNoonMs(pe);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Growth over 1, 3, 5, 10 and 20 years from the latest value. A horizon is left out when the
 * history does not reach back that far (a company with 12 years shows up to 10Y). Periods are
 * matched by date when the rows carry one, so a missing quarter does not shift the comparison.
 * A horizon the history covers but where growth cannot be expressed (a loss at either end) is
 * kept with no value.
 */
export function computeHorizonPills(
  points: { ms: number | null; v: number | null }[],
  periodsPerYear: number,
  horizons: readonly number[] = GROWTH_HORIZONS,
): HorizonPill[] {
  let last = -1;
  for (let i = points.length - 1; i >= 0; i--) {
    const v = points[i]!.v;
    if (v != null && Number.isFinite(v)) {
      last = i;
      break;
    }
  }
  if (last < 0) return [];
  const end = points[last]!;
  const endV = end.v as number;
  const byDate = end.ms != null && points.every((p) => p.ms != null);
  // A quarter may be dated a few days off its anniversary; a fiscal year a few weeks.
  const tolerance = (periodsPerYear >= 4 ? 46 : 120) * MS_PER_DAY;
  const out: HorizonPill[] = [];
  for (const years of horizons) {
    let start: number | null | undefined;
    if (byDate) {
      const target = shiftYears(end.ms!, -years);
      let best: { gap: number; v: number | null } | null = null;
      for (let i = 0; i < last; i++) {
        const gap = Math.abs(points[i]!.ms! - target);
        if (gap <= tolerance && (!best || gap < best.gap)) best = { gap, v: points[i]!.v };
      }
      if (!best) continue;
      start = best.v;
    } else {
      const idx = last - years * periodsPerYear;
      if (idx < 0) continue;
      start = points[idx]!.v;
    }
    if (start == null || !Number.isFinite(start)) {
      out.push({ years, pct: null });
      continue;
    }
    const pct =
      years === 1
        ? start === 0
          ? null
          : ((endV - start) / Math.abs(start)) * 100
        : start > 0 && endV >= 0
          ? cagr(start, endV, years)
          : null;
    out.push({ years, pct });
  }
  return out;
}

export function growthPillsForKey(
  rows: Record<string, unknown>[],
  key: string,
  freq: "annual" | "quarterly",
): GrowthPills {
  const perYear = freq === "annual" ? 1 : 4;
  const values = extractSeriesValues(rows, key);
  return {
    ...computeGrowthPills(values, perYear),
    horizons: computeHorizonPills(
      rows.map((r, i) => ({ ms: rowTime(r), v: values[i] ?? null })),
      perYear,
    ),
  };
}

/** Average yearly price change over each horizon the daily history covers. */
export function computePriceHorizons(bars: DatedClose[], horizons: readonly number[]): HorizonPill[] {
  const points = bars
    .map((bar) => ({ ms: utcNoonMs(bar.date), close: bar.close }))
    .filter((bar) => Number.isFinite(bar.ms) && Number.isFinite(bar.close) && bar.close > 0)
    .sort((a, b) => a.ms - b.ms);
  if (points.length < 2) return [];
  const end = points[points.length - 1]!;
  const slack = COVERAGE_SLACK_DAYS * MS_PER_DAY;
  const out: HorizonPill[] = [];
  for (const years of horizons) {
    const target = shiftYears(end.ms, -years);
    if (points[0]!.ms > target + slack) continue;
    let best: { gap: number; close: number } | null = null;
    for (const p of points) {
      const gap = Math.abs(p.ms - target);
      if (gap <= slack && (!best || gap < best.gap)) best = { gap, close: p.close };
    }
    if (!best) continue;
    out.push({ years, pct: years === 1 ? ((end.close - best.close) / best.close) * 100 : cagr(best.close, end.close, years) });
  }
  return out;
}

export type GrowthPillsEntry = {
  label?: string;
  pills: GrowthPills;
  /** When true, decreasing values render green and increasing values render red. */
  invertColors?: boolean;
};

export function growthPillsEntries(
  rows: Record<string, unknown>[],
  keys: { key: string; label?: string }[],
  freq: "annual" | "quarterly",
): GrowthPillsEntry[] {
  return keys.map(({ key, label }) => ({
    label,
    pills: growthPillsForKey(rows, key, freq),
    invertColors: isShareCountGrowthKey(key),
  }));
}
