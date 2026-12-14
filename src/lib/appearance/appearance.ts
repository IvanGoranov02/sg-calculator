import { normalizeHex } from "@/lib/appearance/contrast";
import { ACCENT_IDS, type AccentId, THEME_IDS, THEME_SCHEME, type ThemeId } from "@/lib/appearance/themes";
import { THEME_STORAGE_KEY } from "@/lib/preferences/preferences";

export const APPEARANCE_STORAGE_KEY = "sg-appearance-v1";
export const APPEARANCE_EVENT = "sg-appearance-changed";

export const FONT_SCALES = [0.875, 1, 1.125, 1.2, 1.25] as const;
export const DEFAULT_FONT_SCALE = 1.2;

export const BACKGROUNDS = ["solid", "gradient", "pattern"] as const;
export type BackgroundStyle = (typeof BACKGROUNDS)[number];

export const DENSITIES = ["comfortable", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export const FONT_FAMILIES = ["inter", "system"] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export const GAIN_PALETTES = ["semantic", "colorblind"] as const;
export type GainPalette = (typeof GAIN_PALETTES)[number];

export const REDUCE_MOTIONS = ["system", "on", "off"] as const;
export type ReduceMotion = (typeof REDUCE_MOTIONS)[number];

export const SYSTEM_FONT_STACK =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif';

export type Appearance = {
  theme: ThemeId;
  accent: AccentId;
  customAccent: string;
  fontScale: number;
  density: Density;
  background: BackgroundStyle;
  backgroundIntensity: number;
  reduceMotion: ReduceMotion;
  fontFamily: FontFamily;
  gainPalette: GainPalette;
  updatedAt: string | null;
};

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "dark",
  accent: "default",
  customAccent: "#5b8cff",
  fontScale: DEFAULT_FONT_SCALE,
  density: "comfortable",
  background: "gradient",
  backgroundIntensity: 40,
  reduceMotion: "system",
  fontFamily: "inter",
  gainPalette: "semantic",
  updatedAt: null,
};

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

export function snapFontScale(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_FONT_SCALE;
  const scale = n > 3 ? n / 100 : n;
  let best: number = FONT_SCALES[0];
  let bestDist = Infinity;
  for (const step of FONT_SCALES) {
    const dist = Math.abs(step - scale);
    if (dist < bestDist) {
      best = step;
      bestDist = dist;
    }
  }
  return best;
}

function clampIntensity(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_APPEARANCE.backgroundIntensity;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function parseUpdatedAt(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString();
}

export function normalizeAppearance(input: unknown, legacyTheme?: string | null): Appearance {
  const src = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const themeInput = src.theme;
  const hadTheme = isOneOf(themeInput, THEME_IDS);
  let theme: ThemeId = hadTheme ? themeInput : DEFAULT_APPEARANCE.theme;
  if (!hadTheme && (legacyTheme === "light" || legacyTheme === "dark")) theme = legacyTheme;

  const accent = isOneOf(src.accent, ACCENT_IDS) ? src.accent : DEFAULT_APPEARANCE.accent;
  const custom = typeof src.customAccent === "string" ? normalizeHex(src.customAccent) : null;

  return {
    theme,
    accent,
    customAccent: custom ?? DEFAULT_APPEARANCE.customAccent,
    fontScale: snapFontScale(src.fontScale),
    density: isOneOf(src.density, DENSITIES) ? src.density : DEFAULT_APPEARANCE.density,
    background: isOneOf(src.background, BACKGROUNDS) ? src.background : DEFAULT_APPEARANCE.background,
    backgroundIntensity: clampIntensity(src.backgroundIntensity),
    reduceMotion: isOneOf(src.reduceMotion, REDUCE_MOTIONS) ? src.reduceMotion : DEFAULT_APPEARANCE.reduceMotion,
    fontFamily: isOneOf(src.fontFamily, FONT_FAMILIES) ? src.fontFamily : DEFAULT_APPEARANCE.fontFamily,
    gainPalette: isOneOf(src.gainPalette, GAIN_PALETTES) ? src.gainPalette : DEFAULT_APPEARANCE.gainPalette,
    updatedAt: parseUpdatedAt(src.updatedAt),
  };
}

export function parseAppearance(raw: string | null, legacyTheme: string | null): Appearance {
  if (raw == null || raw.trim() === "") return normalizeAppearance(null, legacyTheme);
  try {
    return normalizeAppearance(JSON.parse(raw) as unknown, legacyTheme);
  } catch {
    return normalizeAppearance(null, legacyTheme);
  }
}

export function appearanceFromUnknown(value: unknown): Appearance | null {
  if (value == null) return null;
  if (typeof value !== "object") return null;
  return normalizeAppearance(value);
}

export function stampAppearance(appearance: Appearance, at = new Date()): Appearance {
  return { ...appearance, updatedAt: at.toISOString() };
}

/** True when the stored account copy is newer than an incoming write. */
export function shouldKeepStoredAppearance(stored: Appearance | null, incoming: Appearance): boolean {
  return Boolean(stored?.updatedAt && incoming.updatedAt && stored.updatedAt > incoming.updatedAt);
}

export function appearanceContentKey(appearance: Appearance): string {
  const rest: Omit<Appearance, "updatedAt"> & { updatedAt?: string | null } = { ...appearance };
  delete rest.updatedAt;
  return JSON.stringify(rest);
}

let snapshot: Appearance = DEFAULT_APPEARANCE;
let snapshotSig = "\u0000unset";

export function readStoredAppearance(): Appearance {
  if (typeof window === "undefined") return DEFAULT_APPEARANCE;
  let raw: string | null = null;
  let legacy: string | null = null;
  try {
    raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    legacy = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return DEFAULT_APPEARANCE;
  }
  const sig = `${raw ?? ""}\u0000${legacy ?? ""}`;
  if (sig === snapshotSig) return snapshot;
  snapshot = parseAppearance(raw, legacy);
  snapshotSig = sig;
  return snapshot;
}

export function writeStoredAppearance(next: Appearance): Appearance {
  const normalized = normalizeAppearance(next);
  if (typeof window === "undefined") return normalized;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(normalized));
    if (normalized.theme !== "system") {
      window.localStorage.setItem(THEME_STORAGE_KEY, THEME_SCHEME[normalized.theme]);
    }
  } catch {
    /* private mode */
  }
  snapshot = normalized;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    const legacy = window.localStorage.getItem(THEME_STORAGE_KEY);
    snapshotSig = `${raw ?? ""}\u0000${legacy ?? ""}`;
  } catch {
    snapshotSig = "\u0000unset";
  }
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
  return normalized;
}
