"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { CircleOff, Maximize2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryAxisTick } from "@/components/stock/CategoryAxisTick";
import { formatCurrencyCompact, formatCurrencyPerShare, formatRatio, formatVolume } from "@/lib/format";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import {
  categoryAxisWidth,
  categoryYearKey,
  CHART_PLOT_RIGHT_MARGIN_PX,
  CHART_Y_AXIS_PX,
  planCategoryTicks,
  seriesCoverage,
} from "@/lib/chartSeriesUtils";
import { GrowthPillsGroup } from "@/components/stock/GrowthPillsRow";
import type { GrowthPillsEntry } from "@/lib/growthPills";
import { cn } from "@/lib/utils";

export type FundamentalSeries = {
  dataKey: string;
  color: string;
  label: string;
};

type ValueFormat = "currency" | "percent" | "ratio" | "perShare" | "compactCount";

type FundamentalChartCardProps = {
  title: string;
  description?: string;
  data: Record<string, unknown>[];
  xKey?: string;
  /** When xKey is ISO period end, formats axis + tooltip labels. */
  xLabelFormatter?: (value: string) => string;
  series: FundamentalSeries[];
  /** Defaults to columns for one series, lines when several series share the chart. */
  chartType?: "bar" | "line";
  valueFormat: ValueFormat;
  className?: string;
  /** One-line growth vs prior period (last two points in range). */
  growthNote?: string | null;
  /** Multi-horizon growth pill badges (1Y / 2Y / 3Y). */
  growthPills?: GrowthPillsEntry[] | null;
  /** Quote currency for per-share amounts (USD when omitted). */
  currency?: string;
  /** Hide the sparse "Data from …" caption under the plot (default: show when sparse). */
  hideCoverageNote?: boolean;
};

type TickPlan = {
  categories: string[];
  visible: Set<string>;
  yearOnly: boolean;
  labelWidths: number[];
  axisWidth: number;
};

/** Plot-box width. State is a number only — the observer lives in the callback, not in render. */
function usePlotWidth(): [number, (node: HTMLDivElement | null) => void] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);

  const setNode = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    const publish = (next: number) => {
      if (!Number.isFinite(next) || next <= 0) return;
      setWidth((prev) => (Math.abs(prev - next) < 1 ? prev : next));
    };
    publish(node.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const measured = entries[0]?.contentRect.width;
      publish(typeof measured === "number" && measured > 0 ? measured : node.getBoundingClientRect().width);
    });
    ro.observe(node);
    observer.current = ro;
  }, []);

  useEffect(() => () => observer.current?.disconnect(), []);

  return [width, setNode];
}

function tickPlanFor(
  data: Record<string, unknown>[],
  xKey: string,
  plotWidth: number,
  periodDisplayLabels: Map<string, string> | null,
  xLabelFormatter?: (value: string) => string,
): TickPlan {
  const categories = data.map((row) => {
    const v = row[xKey];
    return v == null ? "" : String(v);
  });
  const displayLabels = categories.map((category) => {
    const mapped = periodDisplayLabels?.get(category);
    if (mapped) return mapped;
    return xLabelFormatter ? xLabelFormatter(category) : category;
  });
  const planned = planCategoryTicks(categories, categoryAxisWidth(plotWidth), displayLabels);
  return {
    categories,
    visible: new Set(planned.indexes.map((i) => categories[i]!)),
    yearOnly: planned.yearOnly,
    labelWidths: planned.labelWidths,
    axisWidth: planned.axisWidth,
  };
}

function formatTooltipValue(fmt: ValueFormat, v: number, currency?: string): string {
  if (!Number.isFinite(v)) return "—";
  switch (fmt) {
    case "currency":
      return formatCurrencyCompact(v);
    case "percent":
      return `${v.toFixed(1)}%`;
    case "ratio":
      return formatRatio(v);
    case "perShare":
      return formatCurrencyPerShare(v, currency);
    case "compactCount":
      return formatVolume(v);
    default:
      return String(v);
  }
}

function axisTick(fmt: ValueFormat, v: number, currency?: string): string {
  if (!Number.isFinite(v)) return "";
  switch (fmt) {
    case "currency":
      return formatCurrencyCompact(v);
    case "percent":
      return `${v.toFixed(0)}%`;
    case "ratio":
      return formatRatio(v);
    case "perShare":
      return formatCurrencyPerShare(v, currency);
    case "compactCount":
      return formatVolume(v);
    default:
      return String(v);
  }
}

export function FundamentalChartCard({
  title,
  description,
  data,
  xKey = "label",
  xLabelFormatter,
  series,
  chartType,
  valueFormat,
  className,
  growthNote,
  growthPills,
  currency,
  hideCoverageNote = false,
}: FundamentalChartCardProps) {
  const { t } = useI18n();
  const pillLabels = useMemo(
    () => ({
      oneYear: t("chartsFund.pill1Y"),
      twoYear: t("chartsFund.pill2Y"),
      threeYear: t("chartsFund.pill3Y"),
      averageHint: t("chartsFund.pillAverageHint"),
    }),
    [t],
  );
  const resolvedType = chartType ?? (series.length > 1 ? "line" : "bar");
  const keys = series.map((s) => s.dataKey);
  const coverage = seriesCoverage(data, keys, xKey);
  const hasPoints = coverage.pointCount > 0;
  // Flag as sparse only when the emptiness is visually confusing: very few points,
  // or under half the visible range covered (e.g. a metric that only becomes
  // meaningful recently). A single missing period stays clean / un-flagged.
  const isSparse =
    hasPoints &&
    coverage.pointCount < coverage.total &&
    (coverage.pointCount <= 3 || coverage.pointCount / coverage.total < 0.5);
  // Larger dots so 1–2 points stay visible instead of a near-invisible mark.
  const dotRadius = coverage.pointCount <= 3 ? 4 : 2;

  function formatTooltipValueRaw(value: unknown): string {
    const v = Array.isArray(value) ? value[0] : value;
    if (v === undefined || v === null) return "—";
    const n = typeof v === "number" ? v : Number(v);
    return formatTooltipValue(valueFormat, n, currency);
  }

  const periodDisplayLabels = useMemo(() => {
    if (xKey !== "periodEnd") return null;
    const m = new Map<string, string>();
    for (const row of data) {
      const pe = row.periodEnd;
      if (typeof pe !== "string" || !pe) continue;
      const display =
        typeof row.label === "string" && row.label.trim()
          ? row.label
          : xLabelFormatter
            ? xLabelFormatter(pe)
            : pe;
      m.set(pe, display);
    }
    return m;
  }, [data, xKey, xLabelFormatter]);

  /** Longer tooltip names carried by the rows ("Q3 2026"). */
  const periodTitles = useMemo(() => {
    if (xKey !== "periodEnd") return null;
    const m = new Map<string, string>();
    for (const row of data) {
      if (typeof row.periodEnd === "string" && typeof row.periodTitle === "string") m.set(row.periodEnd, row.periodTitle);
    }
    return m.size > 0 ? m : null;
  }, [data, xKey]);

  const formatTooltipLabel = (value: unknown): string =>
    (value != null ? periodTitles?.get(String(value)) : undefined) ?? formatCategoryLabel(value);

  const formatCategoryLabel = (value: unknown): string => {
    if (value == null) return "";
    const s = String(value);
    const mapped = periodDisplayLabels?.get(s);
    if (mapped) return mapped;
    return xLabelFormatter ? xLabelFormatter(s) : s;
  };

  const [cardPlotWidth, setCardPlotNode] = usePlotWidth();
  const [modalPlotWidth, setModalPlotNode] = usePlotWidth();
  const cardPlan = useMemo(
    () => tickPlanFor(data, xKey, cardPlotWidth, periodDisplayLabels, xLabelFormatter),
    [data, xKey, cardPlotWidth, periodDisplayLabels, xLabelFormatter],
  );
  const modalPlan = useMemo(
    () => tickPlanFor(data, xKey, modalPlotWidth, periodDisplayLabels, xLabelFormatter),
    [data, xKey, modalPlotWidth, periodDisplayLabels, xLabelFormatter],
  );

  const formatTick = (value: unknown, yearOnly: boolean): string => {
    if (yearOnly) {
      const year = categoryYearKey(value == null ? "" : String(value));
      if (year) return year;
    }
    return formatCategoryLabel(value);
  };

  const renderChart = (plan: TickPlan) => (
    <ResponsiveContainer width="100%" height="100%">
      {resolvedType === "bar" ? (
        <BarChart data={data} margin={{ top: 8, right: CHART_PLOT_RIGHT_MARGIN_PX, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey={xKey}
            tick={(props) => {
              const raw = props?.payload?.value;
              const key = raw == null ? "" : String(raw);
              const found = plan.categories.indexOf(key);
              const index = found >= 0 ? found : (props?.index ?? 0);
              return (
                <CategoryAxisTick
                  {...props}
                  index={index}
                  total={data.length}
                  show={plan.visible.has(key)}
                  formatValue={(v) => formatTick(v, plan.yearOnly)}
                  axisWidth={plan.axisWidth}
                  labelWidth={plan.labelWidths[index] ?? 0}
                />
              );
            }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval={0}
            minTickGap={0}
            height={28}
          />
          <YAxis
            tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={CHART_Y_AXIS_PX}
            tickFormatter={(v: number) => axisTick(valueFormat, v, currency)}
          />
          <Tooltip
            formatter={formatTooltipValueRaw as never}
            labelFormatter={(label) => formatTooltipLabel(label)}
            contentStyle={{
              background: "rgba(9,9,11,0.95)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            labelStyle={{ color: "var(--muted-foreground)" }}
          />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 11 }} /> : null}
          {series.map((s) => (
            <Bar
              key={s.dataKey}
              dataKey={s.dataKey}
              name={s.label}
              fill={s.color}
              radius={[3, 3, 0, 0]}
              maxBarSize={48}
            />
          ))}
        </BarChart>
      ) : (
        <LineChart data={data} margin={{ top: 8, right: CHART_PLOT_RIGHT_MARGIN_PX, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey={xKey}
            tick={(props) => {
              const raw = props?.payload?.value;
              const key = raw == null ? "" : String(raw);
              const found = plan.categories.indexOf(key);
              const index = found >= 0 ? found : (props?.index ?? 0);
              return (
                <CategoryAxisTick
                  {...props}
                  index={index}
                  total={data.length}
                  show={plan.visible.has(key)}
                  formatValue={(v) => formatTick(v, plan.yearOnly)}
                  axisWidth={plan.axisWidth}
                  labelWidth={plan.labelWidths[index] ?? 0}
                />
              );
            }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval={0}
            minTickGap={0}
            height={28}
          />
          <YAxis
            tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={CHART_Y_AXIS_PX}
            tickFormatter={(v: number) => axisTick(valueFormat, v, currency)}
          />
          <Tooltip
            formatter={formatTooltipValueRaw as never}
            labelFormatter={(label) => formatTooltipLabel(label)}
            contentStyle={{
              background: "rgba(9,9,11,0.95)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              fontSize: "12px",
            }}
            labelStyle={{ color: "var(--muted-foreground)" }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {series.map((s) => (
            <Line
              key={s.dataKey}
              type="monotone"
              dataKey={s.dataKey}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              dot={{ r: dotRadius, strokeWidth: 0 }}
              activeDot={{ r: dotRadius + 2 }}
              connectNulls
            />
          ))}
        </LineChart>
      )}
    </ResponsiveContainer>
  );

  const coverageNote =
    !hideCoverageNote && hasPoints && isSparse
      ? coverage.pointCount === 1
        ? t("chartsFund.chartSinglePoint")
        : coverage.firstLabel
          ? t("chartsFund.chartCoverageNote", {
              from: coverage.firstLabel,
              n: coverage.pointCount,
              total: coverage.total,
            })
          : null
      : null;

  // Rows that actually carry a value — drives the modal's data table.
  const tableRows = data.filter((row) =>
    keys.some((k) => {
      const v = row[k];
      return v != null && Number.isFinite(typeof v === "number" ? v : Number(v));
    }),
  );

  const sparseBadge = isSparse ? (
    <span
      className="shrink-0 cursor-help rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-amber-300"
      title={t("chartsFund.chartCoverageTitle", {
        n: coverage.pointCount,
        total: coverage.total,
      })}
    >
      {coverage.pointCount}/{coverage.total}
    </span>
  ) : null;

  return (
    <Dialog>
      <Card className={cn("min-w-0 border-border bg-card shadow-lg shadow-sm", className)}>
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base">{title}</CardTitle>
            <div className="flex shrink-0 items-center gap-1.5">
              {sparseBadge}
              {hasPoints ? (
                <DialogTrigger
                  className="rounded-md p-1 text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                  aria-label={t("chartsFund.chartExpand")}
                  title={t("chartsFund.chartExpand")}
                >
                  <Maximize2 className="size-3.5" aria-hidden />
                </DialogTrigger>
              ) : null}
            </div>
          </div>
          {description ? <CardDescription className="text-xs">{description}</CardDescription> : null}
        </CardHeader>
        <CardContent className="min-h-0 min-w-0 pt-0">
          {!hasPoints ? (
            <div className="flex h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 text-center">
              <CircleOff className="size-5 text-muted-foreground/50" aria-hidden />
              <p className="text-sm font-medium text-muted-foreground">{t("chartsFund.chartNoDataTitle")}</p>
            </div>
          ) : (
            <div ref={setCardPlotNode} className="relative h-[220px] min-h-0 min-w-0 w-full">
              <div className="absolute inset-0 min-h-0 min-w-0">
                {renderChart(cardPlan)}
              </div>
            </div>
          )}
          {coverageNote ? (
            <p className="mt-2 text-[11px] leading-snug text-amber-300/80">{coverageNote}</p>
          ) : null}
          {growthNote ? (
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{growthNote}</p>
          ) : null}
          {growthPills && growthPills.length > 0 ? (
            <GrowthPillsGroup entries={growthPills} labels={pillLabels} className="mt-3" />
          ) : null}
        </CardContent>
      </Card>

      <DialogContent>
        <div className="pr-8">
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription className="mt-1">{description}</DialogDescription> : null}
          {coverageNote ? <p className="mt-1 text-xs text-amber-300/80">{coverageNote}</p> : null}
          {growthNote ? <p className="mt-1 text-xs text-muted-foreground">{growthNote}</p> : null}
          {growthPills && growthPills.length > 0 ? (
            <GrowthPillsGroup entries={growthPills} labels={pillLabels} className="mt-2" />
          ) : null}
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          <div ref={setModalPlotNode} className="h-[42vh] min-h-[240px] w-full shrink-0">
            {renderChart(modalPlan)}
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border">
            <table className="w-full min-w-[18rem] text-sm">
              <thead className="sticky top-0 bg-popover text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium">{t("chartsFund.chartTablePeriod")}</th>
                  {series.map((s) => (
                    <th key={s.dataKey} className="px-3 py-2 text-right font-medium" style={{ color: s.color }}>
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row, i) => (
                  <tr key={i} className="border-b border-border/60 last:border-0 hover:bg-muted/50">
                    <td className="px-3 py-1.5 text-left font-mono text-xs text-muted-foreground">
                      {String(
                        row.label ??
                          (xLabelFormatter
                            ? xLabelFormatter(String(row[xKey] ?? ""))
                            : row[xKey] ?? ""),
                      )}
                    </td>
                    {series.map((s) => {
                      const v = row[s.dataKey];
                      const n = v == null ? NaN : typeof v === "number" ? v : Number(v);
                      return (
                        <td key={s.dataKey} className="px-3 py-1.5 text-right font-mono tabular-nums">
                          {Number.isFinite(n) ? formatTooltipValue(valueFormat, n, currency) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
