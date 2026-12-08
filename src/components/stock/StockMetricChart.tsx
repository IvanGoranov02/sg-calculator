"use client";

import { useCallback, useMemo, useState } from "react";
import { Area, AreaChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card, CardContent } from "@/components/ui/card";
import { track } from "@/lib/analytics/track";
import { formatCurrency, formatCurrencyEur, formatVolume } from "@/lib/format";
import { computePriceHorizons, GROWTH_HORIZONS } from "@/lib/growthPills";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { usePreferences } from "@/lib/preferences/PreferencesProvider";
import { barsForRange, downsample, niceTicks, tickIndexes, tickLabel, tickUnitFor } from "@/lib/priceChart";
import type { PerformanceRange, StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import type { TradeMarker } from "@/lib/tradeMarkers";
import { cn } from "@/lib/utils";

const RANGES: PerformanceRange[] = ["1d", "1w", "1m", "3m", "6m", "ytd", "1y", "5y", "max"];
const UP = "var(--series-green)";
const DOWN = "var(--series-red)";

const TEXT = {
  en: {
    section: "Share price",
    tab: { "1d": "1D", "1w": "1W", "1m": "1M", "3m": "3M", "6m": "6M", ytd: "YTD", "1y": "1Y", "5y": "5Y", max: "Max" },
    span: {
      "1d": "Today",
      "1w": "Past week",
      "1m": "Past month",
      "3m": "Past 3 months",
      "6m": "Past 6 months",
      ytd: "Year to date",
      "1y": "Past year",
      "5y": "Past 5 years",
      max: "All time",
    },
    high: "High",
    low: "Low",
    avgVolume: "Avg. daily volume",
    start: "Start",
    prevClose: "Previous close",
    returns: "Average yearly return",
    noData: "No price history for this range.",
    hint: "Hold and drag across the chart to measure a move",
  },
  bg: {
    section: "Цена на акцията",
    tab: { "1d": "1D", "1w": "1W", "1m": "1M", "3m": "3M", "6m": "6M", ytd: "YTD", "1y": "1Y", "5y": "5Y", max: "Макс" },
    span: {
      "1d": "Днес",
      "1w": "Последната седмица",
      "1m": "Последния месец",
      "3m": "Последните 3 месеца",
      "6m": "Последните 6 месеца",
      ytd: "От началото на годината",
      "1y": "Последната година",
      "5y": "Последните 5 години",
      max: "Цялата история",
    },
    high: "Най-висока",
    low: "Най-ниска",
    avgVolume: "Среден дневен обем",
    start: "Начало",
    prevClose: "Предишно затваряне",
    returns: "Средна годишна доходност",
    noData: "Няма ценова история за този период.",
    hint: "Задръж и влачи по графиката, за да измериш движение",
  },
} as const;

type ChartRow = { i: number; date: string; close: number };
/** Fewer points draw faster while the pointer moves; still finer than a pixel column on most screens. */
const CHART_POINTS = 360;

function signed(n: number, body: string): string {
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${body}`;
}

/** What the price chart needs: the stock page passes its whole bundle, the quick window a slimmer one. */
export type PriceChartData = Pick<StockAnalysisBundle, "historical" | "intraday" | "quote" | "eurPerUsd"> & {
  investor?: { currency?: string | null } | null;
};

/** The shortest range that shows every marked quarter. */
function rangeForMarkers(markers: TradeMarker[] | undefined): PerformanceRange {
  if (!markers?.length) return "1y";
  const earliest = markers.reduce((a, m) => (m.start < a ? m.start : a), markers[0]!.start);
  const yearsBack = (Date.now() - Date.parse(`${earliest}T00:00:00Z`)) / (365.25 * 86_400_000);
  return yearsBack <= 1 ? "1y" : yearsBack <= 5 ? "5y" : "max";
}

export function StockMetricChart({ data, markers }: { data: PriceChartData; markers?: TradeMarker[] }) {
  const { locale } = useI18n();
  const c = TEXT[locale === "bg" ? "bg" : "en"];
  const { displayCurrency } = usePreferences();
  const [range, setRange] = useState<PerformanceRange>(() => rangeForMarkers(markers));
  const [hover, setHover] = useState<number | null>(null);
  /** Where the left button went down; with `hover` it spans the move being measured. */
  const [anchor, setAnchor] = useState<number | null>(null);
  /** Pixel x of the hovered / anchored point as the chart itself placed it, so the band sits exactly on the line. */
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [anchorX, setAnchorX] = useState<number | null>(null);

  const rate = data.eurPerUsd;
  // Prices of a non-US listing (ASML.AS, M4I.DE, VOD.L) are already in their own currency: shown as
  // they are, never run through the USD→EUR switch. London prices are pence.
  const listing = (data.investor?.currency ?? "USD").trim() || "USD";
  // Yahoo bars for London stay in pence even where the bundle already relabelled the currency "GBP".
  const pence = /^GB[PXp]$/i.test(listing);
  const native = listing.toUpperCase() !== "USD";
  const eur = !native && displayCurrency === "eur" && rate != null && Number.isFinite(rate) && rate > 0;
  const money = useCallback(
    (v: number) => (native ? formatCurrency(v, pence ? "GBp" : listing) : eur ? formatCurrencyEur(v * rate!) : formatCurrency(v)),
    [native, pence, listing, eur, rate],
  );
  const axisMoney = useCallback(
    (raw: number) => {
      const v = native ? (pence ? raw / 100 : raw) : eur ? raw * rate! : raw;
      const code = native ? (pence ? "GBP" : listing.toUpperCase()) : eur ? "EUR" : "USD";
      try {
        return new Intl.NumberFormat(locale === "bg" ? "bg-BG" : "en-US", {
          style: "currency",
          currency: code,
          maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2,
        }).format(v);
      } catch {
        return v.toFixed(Math.abs(v) >= 100 ? 0 : 2);
      }
    },
    [native, pence, listing, eur, rate, locale],
  );

  const intraday = range === "1d" && Boolean(data.intraday?.length);
  const model = useMemo(() => {
    const raw = barsForRange(data.historical, data.intraday, range);
    if (raw.length === 0) return null;
    const pts = downsample(raw, CHART_POINTS);
    const rows: ChartRow[] = pts.map((p, i) => ({ i, date: p.date, close: p.close }));
    const last = raw[raw.length - 1]!.close;
    // 1D compares with the previous close (what the header shows); other ranges with their first close.
    const prevClose = data.quote.price - data.quote.change;
    const base =
      range === "1d" && Number.isFinite(prevClose) && prevClose > 0 ? prevClose : raw[0]!.close;
    const high = Math.max(...raw.map((p) => p.high));
    const low = Math.min(...raw.map((p) => p.low));
    const vols = raw.map((p) => p.volume).filter((v): v is number => v != null && v > 0);
    const avgVolume = vols.length ? vols.reduce((a, v) => a + v, 0) / vols.length : null;
    const closes = rows.map((r) => r.close);
    const lo = Math.min(...closes, base);
    const hi = Math.max(...closes, base);
    const pad = (hi - lo) * 0.08 || hi * 0.02;
    const yTicks = niceTicks(lo - pad, hi + pad, 4);
    const domain: [number, number] = [Math.min(lo - pad, yTicks[0] ?? lo), Math.max(hi + pad, yTicks[yTicks.length - 1] ?? hi)];
    const unit = tickUnitFor(range, range === "1d" && Boolean(data.intraday?.length));
    const xTicks = tickIndexes(pts, unit);
    // Marked quarters that fall in the range, as spans of chart points.
    const bands = (markers ?? []).flatMap((m) => {
      let x1 = -1;
      let x2 = -1;
      for (const r of rows) {
        const d = r.date.slice(0, 10);
        if (d >= m.start && d <= m.end) {
          if (x1 < 0) x1 = r.i;
          x2 = r.i;
        }
      }
      return x1 < 0 ? [] : [{ ...m, x1, x2 }];
    });
    return { rows, last, base, high, low, avgVolume, yTicks, domain, unit, xTicks, bands };
  }, [data.historical, data.intraday, data.quote.price, data.quote.change, range, markers]);

  const returns = useMemo(() => {
    // 1Y as a plain change, longer horizons as the average per year; only those the history covers.
    return computePriceHorizons(data.historical, GROWTH_HORIZONS)
      .map((h) => ({ label: `${h.years}Y`, pct: h.pct }))
      .filter((r) => r.pct != null && Number.isFinite(r.pct));
  }, [data.historical]);

  const fullDate = useCallback(
    (iso: string) => {
      const loc = locale === "bg" ? "bg-BG" : "en-US";
      const d = new Date(iso.includes("T") ? iso : `${iso}T12:00:00Z`);
      if (intraday) return `${d.toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" })}, ${iso.slice(11, 16)}`;
      return d.toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    },
    [locale, intraday],
  );

  const hovered = model && hover != null ? model.rows[hover] : undefined;
  const shownPrice = hovered?.close ?? model?.last ?? null;
  const delta = model && shownPrice != null ? shownPrice - model.base : 0;
  const deltaPct = model && model.base > 0 ? (delta / model.base) * 100 : 0;
  const up = delta >= 0;
  const measure =
    model && anchor != null && hover != null && anchor !== hover && model.rows[anchor] && model.rows[hover]
      ? (() => {
          const a = Math.min(anchor, hover);
          const b = Math.max(anchor, hover);
          const from = model.rows[a]!;
          const to = model.rows[b]!;
          const move = to.close - from.close;
          return { a, b, from, to, move, pct: from.close > 0 ? (move / from.close) * 100 : 0 };
        })()
      : null;
  // The line colour follows the whole range, not the point under the pointer.
  const rangeUp = model ? model.last >= model.base : true;

  const onMove = useCallback(
    (state: { activeTooltipIndex?: number | string | null; activeCoordinate?: { x: number } } | undefined) => {
      const idx = state?.activeTooltipIndex;
      const n = idx == null ? NaN : Number(idx);
      setHover(Number.isFinite(n) ? n : null);
      const x = state?.activeCoordinate?.x;
      setHoverX(typeof x === "number" && Number.isFinite(x) ? x : null);
    },
    [],
  );

  // Built once per range / data; hovering only updates the headline, so the chart itself is not redrawn.
  const chart = useMemo(() => {
    if (!model) return null;
    const stroke = rangeUp ? UP : DOWN;
    const gradientId = `price-fill-${rangeUp ? "up" : "down"}`;
    const last = model.rows.length - 1;
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={model.rows} margin={{ top: 6, right: 0, bottom: 0, left: 0 }} onMouseMove={onMove}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.22} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="i"
            type="number"
            domain={[0, Math.max(1, last)]}
            ticks={model.xTicks}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            height={24}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickFormatter={(i: number) => (model.rows[i] ? tickLabel(model.rows[i]!.date, model.unit, locale) : "")}
          />
          <YAxis
            orientation="right"
            domain={model.domain}
            ticks={model.yTicks}
            allowDataOverflow
            tickLine={false}
            axisLine={false}
            width={64}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickFormatter={(v: number) => axisMoney(v)}
          />
          {model.yTicks.map((v) => (
            <ReferenceLine key={v} y={v} stroke="var(--border)" strokeOpacity={0.5} />
          ))}
          <ReferenceLine y={model.base} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="2 4" />
          {model.bands.map((b) => (
            <ReferenceArea
              key={`area-${b.start}`}
              x1={b.x1}
              x2={Math.max(b.x2, b.x1 + 0.5)}
              fill={b.kind === "buy" ? UP : DOWN}
              fillOpacity={0.14}
              stroke="none"
              ifOverflow="hidden"
            />
          ))}
          <Area
            type="linear"
            dataKey="close"
            stroke={stroke}
            strokeWidth={1.75}
            fill={`url(#${gradientId})`}
            dot={false}
            activeDot={{ r: 4, fill: stroke, stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
          {model.bands.map((b) => (
            <ReferenceDot
              key={`dot-${b.start}`}
              x={b.x2}
              y={model.rows[b.x2]!.close}
              r={5}
              fill={b.kind === "buy" ? UP : DOWN}
              stroke="var(--card)"
              strokeWidth={2}
              ifOverflow="hidden"
            />
          ))}
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeDasharray: "3 3" }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as ChartRow | undefined) : undefined;
              if (!row) return null;
              const trades = model.bands.filter((b) => row.i >= b.x1 && row.i <= b.x2);
              return (
                <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg">
                  <p className="text-muted-foreground">{fullDate(row.date)}</p>
                  <p className="font-semibold tabular-nums text-foreground">{money(row.close)}</p>
                  {trades.map((b) => (
                    <p key={b.start} className={cn("mt-1 font-medium", b.kind === "buy" ? "text-emerald-400" : "text-red-400")}>
                      {b.label}
                    </p>
                  ))}
                </div>
              );
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    );
  }, [model, rangeUp, onMove, axisMoney, money, fullDate, locale]);

  return (
    <Card className="min-w-0 gap-0 border-border bg-card py-0" aria-label={c.section}>
      <CardContent className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          {/* Change for the range; while the pointer is on the chart: that day's price and change from the start. */}
          <div className="min-w-0" aria-live="polite">
            {measure ? (
              <>
                <div className="flex flex-wrap items-baseline gap-x-2.5">
                  <span
                    className={cn(
                      "text-2xl font-semibold tabular-nums tracking-tight",
                      measure.move >= 0 ? "text-emerald-400" : "text-red-400",
                    )}
                  >
                    {measure.move >= 0 ? "↑" : "↓"} {signed(measure.move, money(Math.abs(measure.move)))}
                  </span>
                  <span className={cn("text-sm font-medium tabular-nums", measure.move >= 0 ? "text-emerald-400" : "text-red-400")}>
                    ({signed(measure.pct, `${Math.abs(measure.pct).toFixed(2)}%`)})
                  </span>
                </div>
                <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                  {fullDate(measure.from.date)} – {fullDate(measure.to.date)}
                </p>
              </>
            ) : model && shownPrice != null ? (
              <>
                <div className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{money(shownPrice)}</span>
                  <span className={cn("text-sm font-medium tabular-nums", up ? "text-emerald-400" : "text-red-400")}>
                    {signed(delta, money(Math.abs(delta)))} ({signed(deltaPct, `${Math.abs(deltaPct).toFixed(2)}%`)})
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{hovered ? (
                    fullDate(hovered.date)
                  ) : (
                    <>
                      {c.span[range]}
                      <span className="hidden md:inline"> · {c.hint}</span>
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{c.noData}</p>
            )}
          </div>
          <div
            role="tablist"
            aria-label={c.section}
            className="-mx-1 flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {RANGES.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={range === id}
                title={c.span[id]}
                onClick={() => {
                  track("chart.range", { range: id });
                  setRange(id);
                  setHover(null);
                  setHoverX(null);
                  setAnchor(null);
                }}
                className={cn(
                  "relative min-h-9 shrink-0 px-2.5 text-xs font-semibold tabular-nums transition-colors sm:px-3",
                  range === id
                    ? "text-foreground after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {c.tab[id]}
              </button>
            ))}
          </div>
        </div>

        <div
          className="relative h-64 min-w-0 cursor-crosshair select-none sm:h-72 lg:h-80"
          onMouseDown={(e) => {
            if (e.button === 0 && hover != null) {
              setAnchor(hover);
              setAnchorX(hoverX);
            }
          }}
          onMouseUp={() => {
            if (measure) track("chart.measure", { range });
            setAnchor(null);
          }}
          onMouseLeave={() => {
            setHover(null);
            setHoverX(null);
            setAnchor(null);
          }}
        >
          {chart}
          {/* Measured span drawn on top of the chart between the two points' own pixel positions
              (top margin 6px, date axis 24px), so dragging never redraws the chart itself. */}
          {measure && anchorX != null && hoverX != null ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 top-1.5" aria-hidden>
              <div
                className={cn(
                  "absolute inset-y-0 border-x border-dashed",
                  measure.move >= 0 ? "border-emerald-400/70 bg-emerald-400/10" : "border-red-400/70 bg-red-400/10",
                )}
                style={{
                  left: Math.min(anchorX, hoverX),
                  width: Math.abs(hoverX - anchorX),
                }}
              />
            </div>
          ) : null}
        </div>

        {model ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border/60 pt-4 text-sm sm:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{range === "1d" ? c.prevClose : c.start}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{money(model.base)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{c.high}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{money(model.high)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{c.low}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{money(model.low)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">{c.avgVolume}</dt>
              <dd className="mt-0.5 font-medium tabular-nums">{model.avgVolume != null ? formatVolume(model.avgVolume) : "—"}</dd>
            </div>
          </dl>
        ) : null}

        {returns.length > 0 ? (
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-sm">
            <span className="text-xs text-muted-foreground">{c.returns}</span>
            {returns.map((r) => (
              <span key={r.label} className="tabular-nums">
                <span className="mr-1.5 text-xs text-muted-foreground">{r.label}</span>
                <span className={cn("font-medium", r.pct! >= 0 ? "text-emerald-400" : "text-red-400")}>
                  {signed(r.pct!, `${Math.abs(r.pct!).toFixed(1)}%`)}
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
