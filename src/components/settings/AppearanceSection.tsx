"use client";

import { useId, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { useSession } from "next-auth/react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FONT_SCALES,
  type Appearance,
  type BackgroundStyle,
  type Density,
  type FontFamily,
  type GainPalette,
} from "@/lib/appearance/appearance";
import { contrastRatio, normalizeHex, pickForeground } from "@/lib/appearance/contrast";
import {
  ACCENT_SWATCHES,
  THEME_IDS,
  THEME_PREVIEW,
  type AccentId,
  type ThemeId,
  type ThemePreview,
} from "@/lib/appearance/themes";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { usePreferences } from "@/lib/preferences/PreferencesProvider";
import { cn } from "@/lib/utils";

const THEME_NAME: Record<ThemeId, string> = {
  system: "settings.themeSystem",
  light: "settings.themeLight",
  dark: "settings.themeDark",
  midnight: "settings.themeMidnight",
  nord: "settings.themeNord",
  solarized: "settings.themeSolarized",
  dracula: "settings.themeDracula",
  contrast: "settings.themeContrast",
  sepia: "settings.themeSepia",
};

const THEME_DESC: Record<ThemeId, string> = {
  system: "settings.themeDescSystem",
  light: "settings.themeDescLight",
  dark: "settings.themeDescDark",
  midnight: "settings.themeDescMidnight",
  nord: "settings.themeDescNord",
  solarized: "settings.themeDescSolarized",
  dracula: "settings.themeDescDracula",
  contrast: "settings.themeDescContrast",
  sepia: "settings.themeDescSepia",
};

const ACCENT_LABEL: Record<Exclude<AccentId, "custom">, string> = {
  default: "settings.accentDefault",
  blue: "settings.accentBlue",
  indigo: "settings.accentIndigo",
  violet: "settings.accentViolet",
  teal: "settings.accentTeal",
  green: "settings.accentGreen",
  amber: "settings.accentAmber",
  rose: "settings.accentRose",
  orange: "settings.accentOrange",
};

function moveIndex(current: number, length: number, key: string): number | null {
  if (key === "ArrowRight" || key === "ArrowDown") return (current + 1) % length;
  if (key === "ArrowLeft" || key === "ArrowUp") return (current - 1 + length) % length;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return null;
}

function onRadioKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number, length: number, select: (index: number) => void) {
  const next = moveIndex(index, length, event.key);
  if (next == null) return;
  event.preventDefault();
  select(next);
}

function formatScale(scale: number): string {
  const percent = Math.round(scale * 1000) / 10;
  return `${percent}%`;
}

function subscribeReducedMotion(onChange: () => void): () => void {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function readReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function PreviewChrome({ preview }: { preview: ThemePreview }) {
  return (
    <div className="flex h-[4.75rem] gap-1.5 overflow-hidden rounded-lg p-1.5" style={{ background: preview.background }}>
      <div
        className="w-3.5 shrink-0 rounded-sm"
        style={{ background: preview.sidebar, boxShadow: `inset 0 0 0 1px ${preview.border}` }}
      />
      <div
        className="flex min-w-0 flex-1 flex-col rounded-md p-1.5"
        style={{ background: preview.card, boxShadow: `inset 0 0 0 1px ${preview.border}` }}
      >
        <div className="h-1.5 w-2/3 rounded-full" style={{ background: preview.primary }} />
        <div className="mt-auto flex h-6 items-end gap-0.5">
          {[45, 70, 55, 88].map((height, index) => (
            <span
              key={height}
              className="w-1.5 rounded-sm"
              style={{
                height: `${height}%`,
                background: index === 3 ? preview.gain : preview.primary,
              }}
            />
          ))}
          <span className="ml-auto text-[9px] font-semibold leading-none" style={{ color: preview.gain }}>
            +2.4
          </span>
          <span className="text-[9px] font-semibold leading-none" style={{ color: preview.loss }}>
            −1.1
          </span>
        </div>
      </div>
    </div>
  );
}

function SystemHalf({ preview }: { preview: ThemePreview }) {
  return (
    <div className="flex h-full min-w-0 p-1" style={{ background: preview.background }}>
      <div
        className="flex min-w-0 flex-1 flex-col rounded-sm p-1"
        style={{ background: preview.card, boxShadow: `inset 0 0 0 1px ${preview.border}` }}
      >
        <div className="h-1 w-2/3 rounded-full" style={{ background: preview.primary }} />
        <div className="mt-auto flex h-5 items-end gap-0.5">
          <span className="h-2/3 w-1 rounded-sm" style={{ background: preview.primary }} />
          <span className="h-full w-1 rounded-sm" style={{ background: preview.gain }} />
          <span className="h-1/2 w-1 rounded-sm" style={{ background: preview.loss }} />
        </div>
      </div>
    </div>
  );
}

function ThemeCard({
  id,
  selected,
  tabIndex,
  label,
  onSelect,
}: {
  id: ThemeId;
  selected: boolean;
  tabIndex: number;
  label: string;
  onSelect: () => void;
}) {
  const preview = id === "system" ? null : THEME_PREVIEW[id];
  return (
    <button
      id={`appearance-theme-${id}`}
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={tabIndex}
      onClick={onSelect}
      className={cn(
        "flex min-h-11 flex-col gap-2 rounded-xl border p-2 text-left outline-none transition",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        selected ? "border-primary ring-2 ring-primary ring-offset-2 ring-offset-background" : "border-border hover:border-primary/50",
      )}
    >
      {id === "system" ? (
        <div className="grid h-[4.75rem] grid-cols-2 overflow-hidden rounded-lg">
          <SystemHalf preview={THEME_PREVIEW.light} />
          <SystemHalf preview={THEME_PREVIEW.dark} />
        </div>
      ) : preview ? (
        <PreviewChrome preview={preview} />
      ) : null}
      <span className="px-0.5 text-xs font-medium text-foreground">{label}</span>
    </button>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const groupId = useId();
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  return (
    <div className="space-y-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/40 p-0.5"
        onKeyDown={(event) =>
          onRadioKeyDown(event, index, options.length, (next) => {
            const option = options[next];
            if (!option) return;
            onChange(option.value);
            document.getElementById(`${groupId}-${option.value}`)?.focus();
          })
        }
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              id={`${groupId}-${option.value}`}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(option.value)}
              className={cn(
                "h-9 min-w-11 flex-1 rounded-md px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LiveSample() {
  const { t } = useI18n();
  return (
    <aside className="rounded-xl border border-border bg-card p-4 shadow-card lg:sticky lg:top-4">
      <h3 className="text-sm font-medium">{t("settings.sampleTitle")}</h3>
      <div className="mt-3 flex gap-1 rounded-lg bg-sidebar p-1 text-[11px]">
        <span className="rounded-md bg-sidebar-accent px-2 py-1 font-medium text-sidebar-accent-foreground">
          {t("nav.dashboard")}
        </span>
        <span className="px-2 py-1 text-muted-foreground">{t("nav.portfolio")}</span>
      </div>
      <div className="mt-3 flex h-16 items-end gap-1.5" aria-hidden>
        {[
          ["bg-chart-1", "46%"],
          ["bg-chart-2", "72%"],
          ["bg-chart-3", "58%"],
          ["bg-chart-4", "84%"],
          ["bg-chart-5", "40%"],
        ].map(([color, height]) => (
          <div key={color} className={cn("w-full rounded-sm", color)} style={{ height }} />
        ))}
      </div>
      <div className="mt-3 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
        <p className="text-muted-foreground">AAPL</p>
        <p className="font-medium text-emerald-400">+2.4%</p>
      </div>
      <table className="mt-3 w-full text-xs">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-1.5 font-medium">{t("settings.sampleSymbol")}</th>
            <th className="py-1.5 text-right font-medium">{t("settings.sampleChange")}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border">
            <td className="py-1.5">MSFT</td>
            <td className="py-1.5 text-right font-medium text-emerald-400">+2.4%</td>
          </tr>
          <tr>
            <td className="py-1.5">TSLA</td>
            <td className="py-1.5 text-right font-medium text-red-400">−1.1%</td>
          </tr>
        </tbody>
      </table>
      <Input className="mt-3" placeholder={t("settings.sampleInput")} aria-label={t("settings.sampleInput")} readOnly />
      <div className="mt-3 h-8 animate-pulse rounded-lg bg-muted" aria-hidden />
      <Button type="button" className="mt-3 w-full" tabIndex={-1}>
        vrozex
      </Button>
    </aside>
  );
}

export function AppearanceSection() {
  const { t } = useI18n();
  const { status } = useSession();
  const { appearance, setAppearance, resetAppearance, prefersDark } = usePreferences();
  const fontLabelId = useId();
  const intensityId = useId();
  const systemReduced = useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => false);
  const reduced = appearance.reduceMotion === "system" ? systemReduced : appearance.reduceMotion === "on";
  const [hex, setHex] = useState(appearance.customAccent);
  const [syncedAccent, setSyncedAccent] = useState(appearance.customAccent);
  if (appearance.customAccent !== syncedAccent) {
    setSyncedAccent(appearance.customAccent);
    setHex(appearance.customAccent);
  }
  const themeIndex = Math.max(0, THEME_IDS.indexOf(appearance.theme));
  const fontIndex = Math.max(0, FONT_SCALES.indexOf(appearance.fontScale as (typeof FONT_SCALES)[number]));
  const scheme = appearance.theme === "system" ? (prefersDark ? "dark" : "light") : appearance.theme === "light" || appearance.theme === "solarized" || appearance.theme === "sepia" ? "light" : "dark";
  const customRatio = contrastRatio(pickForeground(appearance.customAccent), appearance.customAccent);

  function patch(next: Partial<Appearance>) {
    setAppearance(next);
  }

  function selectTheme(id: ThemeId) {
    patch({ theme: id });
    document.getElementById(`appearance-theme-${id}`)?.focus();
  }

  const accentIds: AccentId[] = ["default", ...ACCENT_SWATCHES.map((swatch) => swatch.id), "custom"];
  const accentIndex = Math.max(0, accentIds.indexOf(appearance.accent));
  const defaultPrimary =
    appearance.theme === "system"
      ? THEME_PREVIEW[prefersDark ? "dark" : "light"].primary
      : THEME_PREVIEW[appearance.theme].primary;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
      <div className="flex flex-col gap-6">
        <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5" aria-labelledby="appearance-heading">
          <h2 id="appearance-heading" className="text-base font-semibold tracking-tight">
            {t("settings.appearance")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.appearanceHint")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {status === "authenticated" ? t("settings.appearanceSync") : t("settings.appearanceLocal")}
          </p>

          <div
            role="radiogroup"
            aria-label={t("settings.theme")}
            className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3"
            onKeyDown={(event) => onRadioKeyDown(event, themeIndex, THEME_IDS.length, (next) => selectTheme(THEME_IDS[next]!))}
          >
            {THEME_IDS.map((id) => (
              <ThemeCard
                key={id}
                id={id}
                label={t(THEME_NAME[id])}
                selected={appearance.theme === id}
                tabIndex={appearance.theme === id ? 0 : -1}
                onSelect={() => patch({ theme: id })}
              />
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{t(THEME_DESC[appearance.theme])}</p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
          <h2 className="text-sm font-medium">{t("settings.accent")}</h2>
          <div
            role="radiogroup"
            aria-label={t("settings.accent")}
            className="mt-3 flex flex-wrap items-center gap-2"
            onKeyDown={(event) =>
              onRadioKeyDown(event, accentIndex, accentIds.length, (next) => {
                const id = accentIds[next];
                if (!id) return;
                patch({ accent: id });
                document.getElementById(`appearance-accent-${id}`)?.focus();
              })
            }
          >
            <button
              id="appearance-accent-default"
              type="button"
              role="radio"
              aria-checked={appearance.accent === "default"}
              aria-label={t("settings.accentDefault")}
              tabIndex={appearance.accent === "default" ? 0 : -1}
              onClick={() => patch({ accent: "default" })}
              className={cn(
                "h-11 w-11 rounded-full border-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                appearance.accent === "default" ? "border-primary" : "border-border",
              )}
              style={{ background: `conic-gradient(${defaultPrimary}, #5eead4, #c4b5fd, ${defaultPrimary})` }}
            />
            {ACCENT_SWATCHES.map((swatch) => {
              const selected = appearance.accent === swatch.id;
              return (
                <button
                  key={swatch.id}
                  id={`appearance-accent-${swatch.id}`}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={t(ACCENT_LABEL[swatch.id])}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => patch({ accent: swatch.id })}
                  className={cn(
                    "h-11 w-11 rounded-full border-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected ? "border-foreground" : "border-transparent",
                  )}
                  style={{ background: scheme === "dark" ? swatch.dark : swatch.light }}
                />
              );
            })}
            <label
              id="appearance-accent-custom"
              role="radio"
              aria-checked={appearance.accent === "custom"}
              tabIndex={appearance.accent === "custom" ? 0 : -1}
              className={cn(
                "relative h-11 w-11 overflow-hidden rounded-full border-2",
                appearance.accent === "custom" ? "border-foreground" : "border-border",
              )}
              style={{ background: appearance.customAccent }}
            >
              <input
                type="color"
                value={appearance.customAccent}
                aria-label={t("settings.accentCustom")}
                className="absolute -inset-2 h-16 w-16 cursor-pointer opacity-0"
                onChange={(event) => {
                  const next = normalizeHex(event.target.value);
                  if (!next) return;
                  patch({ accent: "custom", customAccent: next });
                }}
              />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Label htmlFor="accent-hex" className="sr-only">
              {t("settings.accentHex")}
            </Label>
            <Input
              id="accent-hex"
              value={hex}
              spellCheck={false}
              autoCapitalize="off"
              className="max-w-[8.5rem] font-mono uppercase"
              aria-label={t("settings.accentHex")}
              onChange={(event) => {
                const next = event.target.value;
                setHex(next);
                const parsed = normalizeHex(next);
                if (parsed && parsed.length === 7) patch({ accent: "custom", customAccent: parsed });
              }}
            />
          </div>
          {appearance.accent === "custom" && customRatio < 4.5 ? (
            <p className="mt-2 text-xs text-amber-400" role="status">
              {t("settings.accentContrast")}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
          <div className="flex items-end justify-between gap-3">
            <Label id={fontLabelId} htmlFor="font-scale" className="text-sm font-medium text-foreground">
              {t("settings.fontSize")}
            </Label>
            <span className="text-sm tabular-nums text-muted-foreground">{formatScale(appearance.fontScale)}</span>
          </div>
          <input
            id="font-scale"
            type="range"
            min={0}
            max={FONT_SCALES.length - 1}
            step={1}
            value={fontIndex}
            aria-labelledby={fontLabelId}
            aria-valuemin={87.5}
            aria-valuemax={125}
            aria-valuenow={Math.round(appearance.fontScale * 1000) / 10}
            aria-valuetext={formatScale(appearance.fontScale)}
            onChange={(event) => {
              const next = FONT_SCALES[Number(event.target.value)];
              if (next) patch({ fontScale: next });
            }}
            className="mt-3 w-full accent-primary"
          />
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>87.5%</span>
            <span>125%</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => patch({ fontScale: 1.2 })}
          >
            {t("settings.fontSizeReset")}
          </Button>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Segmented<FontFamily>
              label={t("settings.fontFamily")}
              value={appearance.fontFamily}
              options={[
                { value: "inter", label: t("settings.fontInter") },
                { value: "system", label: t("settings.fontSystem") },
              ]}
              onChange={(fontFamily) => patch({ fontFamily })}
            />
            <Segmented<Density>
              label={t("settings.density")}
              value={appearance.density}
              options={[
                { value: "comfortable", label: t("settings.densityComfortable") },
                { value: "compact", label: t("settings.densityCompact") },
              ]}
              onChange={(density) => patch({ density })}
            />
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
          <Segmented<BackgroundStyle>
            label={t("settings.background")}
            value={appearance.background}
            options={[
              { value: "solid", label: t("settings.backgroundSolid") },
              { value: "gradient", label: t("settings.backgroundGradient") },
              { value: "pattern", label: t("settings.backgroundPattern") },
            ]}
            onChange={(background) => patch({ background })}
          />
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <Label htmlFor={intensityId} className="text-xs text-muted-foreground">
                {t("settings.backgroundIntensity")}
              </Label>
              <span className="text-xs tabular-nums text-muted-foreground">{appearance.backgroundIntensity}</span>
            </div>
            <input
              id={intensityId}
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={appearance.background === "solid"}
              value={appearance.backgroundIntensity}
              aria-valuetext={String(appearance.backgroundIntensity)}
              onChange={(event) => patch({ backgroundIntensity: Number(event.target.value) })}
              className="mt-2 w-full accent-primary disabled:opacity-40"
            />
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Label id="reduce-motion-label" className="text-sm font-medium text-foreground">
                {t("settings.reduceMotion")}
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                {appearance.reduceMotion === "system"
                  ? t("settings.reduceMotionSystem")
                  : reduced
                    ? t("settings.reduceMotionOn")
                    : t("settings.reduceMotionOff")}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reduced}
              aria-labelledby="reduce-motion-label"
              onClick={() => patch({ reduceMotion: reduced ? "off" : "on" })}
              className={cn(
                "relative h-7 w-12 shrink-0 rounded-full border border-border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                reduced ? "bg-primary" : "bg-muted",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-5 rounded-full bg-card shadow-sm transition-[left]",
                  reduced ? "left-6" : "left-0.5",
                )}
              />
            </button>
          </div>

          <div className="mt-5">
            <Segmented<GainPalette>
              label={t("settings.gainPalette")}
              value={appearance.gainPalette}
              options={[
                { value: "semantic", label: t("settings.gainSemantic") },
                { value: "colorblind", label: t("settings.gainColorblind") },
              ]}
              onChange={(gainPalette) => patch({ gainPalette })}
            />
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
          <Button type="button" variant="outline" onClick={resetAppearance}>
            {t("settings.resetAppearance")}
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">{t("settings.resetAppearanceHint")}</p>
        </section>
      </div>
      <LiveSample />
    </div>
  );
}
