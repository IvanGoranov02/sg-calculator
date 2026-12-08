"use client";

import { growthPillColorPositive, type GrowthPills, type GrowthPillsEntry } from "@/lib/growthPills";
import { cn } from "@/lib/utils";

type GrowthPillProps = {
  label: string;
  pct: number | null;
  invertColors?: boolean;
};

export function GrowthPill({ label, pct, invertColors = false, title }: GrowthPillProps & { title?: string }) {
  if (pct == null || !Number.isFinite(pct)) {
    return (
      <span title={title} className="rounded-full bg-muted px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted-foreground">
        {label}: —
      </span>
    );
  }
  const displayPos = pct >= 0;
  const colorPos = growthPillColorPositive(pct, invertColors);
  return (
    <span
      title={title}
      className={cn(
        "rounded-full px-2.5 py-1 font-mono text-[11px] tabular-nums",
        colorPos ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300",
      )}
    >
      {label}: {displayPos ? "+" : ""}
      {pct.toFixed(2)}%
    </span>
  );
}

/** "1Y" → "10Y", "1 г." → "10 г.": the one-year label with another number of years. */
function horizonLabel(oneYear: string, years: number): string {
  return /1/.test(oneYear) ? oneYear.replace("1", String(years)) : `${years}Y`;
}

type GrowthPillsRowProps = {
  pills: GrowthPills;
  labels: {
    oneYear: string;
    twoYear: string;
    threeYear: string;
    /** Tooltip of the longer horizons (average growth per year). */
    averageHint?: string;
  };
  invertColors?: boolean;
  className?: string;
  /** Extra horizons rendered only when a finite percent exists (missing periods are omitted). */
  extraPills?: { label: string; pct: number | null }[];
};

export function GrowthPillsRow({
  pills,
  labels,
  invertColors = false,
  className,
  extraPills,
}: GrowthPillsRowProps) {
  if (pills.horizons) {
    if (pills.horizons.length === 0) return null;
    return (
      <div className={cn("flex flex-wrap gap-2", className)}>
        {pills.horizons.map((h) => (
          <GrowthPill
            key={h.years}
            label={horizonLabel(labels.oneYear, h.years)}
            pct={h.pct}
            invertColors={invertColors}
            title={h.years > 1 ? labels.averageHint : undefined}
          />
        ))}
      </div>
    );
  }
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <GrowthPill label={labels.oneYear} pct={pills.oneYear} invertColors={invertColors} />
      <GrowthPill label={labels.twoYear} pct={pills.twoYear} invertColors={invertColors} />
      <GrowthPill label={labels.threeYear} pct={pills.threeYear} invertColors={invertColors} />
      {extraPills?.map((pill) =>
        pill.pct != null && Number.isFinite(pill.pct) ? (
          <GrowthPill key={pill.label} label={pill.label} pct={pill.pct} invertColors={invertColors} />
        ) : null,
      )}
    </div>
  );
}

type GrowthPillsGroupProps = {
  entries: GrowthPillsEntry[];
  labels: GrowthPillsRowProps["labels"];
  className?: string;
};

export function GrowthPillsGroup({ entries, labels, className }: GrowthPillsGroupProps) {
  if (entries.length === 0) return null;
  if (entries.length === 1 && !entries[0]!.label) {
    return (
      <GrowthPillsRow
        pills={entries[0]!.pills}
        labels={labels}
        invertColors={entries[0]!.invertColors}
        className={className}
      />
    );
  }
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {entries.map((entry, i) => (
        <div key={entry.label ?? i} className="flex flex-wrap items-center gap-2">
          {entry.label ? (
            <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{entry.label}</span>
          ) : null}
          <GrowthPillsRow pills={entry.pills} labels={labels} invertColors={entry.invertColors} />
        </div>
      ))}
    </div>
  );
}
