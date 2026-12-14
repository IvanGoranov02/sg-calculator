import { pickForeground } from "@/lib/appearance/contrast";

export const THEME_IDS = [
  "system",
  "light",
  "dark",
  "midnight",
  "nord",
  "solarized",
  "dracula",
  "contrast",
  "sepia",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const ACCENT_IDS = [
  "default",
  "blue",
  "indigo",
  "violet",
  "teal",
  "green",
  "amber",
  "rose",
  "orange",
  "custom",
] as const;

export type AccentId = (typeof ACCENT_IDS)[number];

export type Scheme = "light" | "dark";

export type ThemePreview = {
  background: string;
  card: string;
  foreground: string;
  muted: string;
  primary: string;
  border: string;
  gain: string;
  loss: string;
  sidebar: string;
};

/** CSS variables a curated theme owns. Light and dark stay in globals.css. */
export type ThemeTokens = Record<string, string>;

const DARK_SERIES: ThemeTokens = {
  "--series-blue": "#5b8def",
  "--series-violet": "#8b6cf0",
  "--series-amber": "#fbbf24",
  "--series-rose": "#fb7185",
  "--series-cyan": "#22d3ee",
  "--series-pink": "#e66fb0",
  "--series-indigo": "#818cf8",
  "--series-orange": "#fb923c",
  "--series-lime": "#4ade80",
  "--series-slate": "#94a3b8",
  "--series-sky": "#4fc3e8",
  "--series-purple": "#c084fc",
  "--series-fuchsia": "#e879f9",
  "--series-teal": "#2dd4bf",
  "--series-leaf": "#22c55e",
  "--series-gold": "#eab308",
  "--series-emerald": "#10b981",
};

const LIGHT_SERIES: ThemeTokens = {
  "--series-blue": "#3d6fd9",
  "--series-violet": "#6f4fd6",
  "--series-amber": "#d4950a",
  "--series-rose": "#e2455a",
  "--series-cyan": "#0fa3c0",
  "--series-pink": "#cc4b97",
  "--series-indigo": "#5a63dc",
  "--series-orange": "#e2701a",
  "--series-lime": "#2aa957",
  "--series-slate": "#64748b",
  "--series-sky": "#2799c9",
  "--series-purple": "#9a55e0",
  "--series-fuchsia": "#c24fd6",
  "--series-teal": "#14a898",
  "--series-leaf": "#1aa14c",
  "--series-gold": "#ca9a06",
  "--series-emerald": "#0e9f6e",
};

const DARK_SHADOW =
  "0 1px 0 rgba(255, 255, 255, 0.05) inset, 0 12px 32px -16px rgba(2, 6, 20, 0.85)";
const LIGHT_SHADOW = "0 1px 2px rgba(28, 32, 51, 0.05), 0 8px 24px -12px rgba(28, 32, 51, 0.16)";

type Surface = {
  scheme: Scheme;
  background: string;
  foreground: string;
  card: string;
  popover: string;
  primary: string;
  primaryForeground?: string;
  secondary: string;
  secondaryForeground?: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  border: string;
  input: string;
  ring?: string;
  sidebar: string;
  sidebarForeground?: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  sidebarBorder: string;
  gain: string;
  gainSoft: string;
  gainDeep: string;
  gainTint: string;
  loss: string;
  lossSoft: string;
  lossDeep: string;
  charts: [string, string, string, string, string];
  amber: string;
  amberSoft: string;
  amberDeep: string;
  amberTint: string;
  sky: string;
  shadow?: string;
  series?: ThemeTokens;
};

function tokensFrom(s: Surface): ThemeTokens {
  const primaryFg = s.primaryForeground ?? pickForeground(s.primary);
  const series = s.series ?? (s.scheme === "dark" ? DARK_SERIES : LIGHT_SERIES);
  const fg = s.foreground;
  return {
    "--background": s.background,
    "--foreground": fg,
    "--card": s.card,
    "--card-foreground": fg,
    "--popover": s.popover,
    "--popover-foreground": fg,
    "--primary": s.primary,
    "--primary-foreground": primaryFg,
    "--secondary": s.secondary,
    "--secondary-foreground": s.secondaryForeground ?? fg,
    "--muted": s.muted,
    "--muted-foreground": s.mutedForeground,
    "--accent": s.accent,
    "--accent-foreground": s.accentForeground,
    "--destructive": s.destructive,
    "--border": s.border,
    "--input": s.input,
    "--ring": s.ring ?? s.primary,
    "--chart-1": s.charts[0],
    "--chart-2": s.charts[1],
    "--chart-3": s.charts[2],
    "--chart-4": s.charts[3],
    "--chart-5": s.charts[4],
    "--sidebar": s.sidebar,
    "--sidebar-foreground": s.sidebarForeground ?? fg,
    "--sidebar-primary": s.primary,
    "--sidebar-primary-foreground": primaryFg,
    "--sidebar-accent": s.sidebarAccent,
    "--sidebar-accent-foreground": s.sidebarAccentForeground,
    "--sidebar-border": s.sidebarBorder,
    "--sidebar-ring": s.ring ?? s.primary,
    "--shadow-card": s.shadow ?? (s.scheme === "dark" ? DARK_SHADOW : LIGHT_SHADOW),
    "--color-emerald-300": s.gainSoft,
    "--color-emerald-400": s.gain,
    "--color-emerald-500": s.gain,
    "--color-emerald-600": s.gainDeep,
    "--color-emerald-950": s.gainTint,
    "--color-red-300": s.lossSoft,
    "--color-red-400": s.loss,
    "--color-red-500": s.lossDeep,
    "--color-amber-300": s.amberSoft,
    "--color-amber-400": s.amber,
    "--color-amber-500": s.amberDeep,
    "--color-amber-950": s.amberTint,
    "--color-sky-400": s.sky,
    ...series,
    "--series-green": s.gain,
    "--series-red": s.loss,
  };
}

const midnight = tokensFrom({
  scheme: "dark",
  background: "#070b14",
  foreground: "#e8eefc",
  card: "#101828",
  popover: "#152033",
  primary: "#9db6ff",
  secondary: "#1a2740",
  muted: "#182338",
  mutedForeground: "#a8b7d4",
  accent: "#1c3054",
  accentForeground: "#dbe6ff",
  destructive: "#ff8b9a",
  border: "#2a3b58",
  input: "#334866",
  sidebar: "#060912",
  sidebarAccent: "#182848",
  sidebarAccentForeground: "#dbe6ff",
  sidebarBorder: "#1c2942",
  gain: "#5ee9b5",
  gainSoft: "#8df0c8",
  gainDeep: "#34d399",
  gainTint: "#0c2e24",
  loss: "#ff9aab",
  lossSoft: "#ffc1ca",
  lossDeep: "#ff7589",
  charts: ["#9db6ff", "#5eead4", "#c4b5fd", "#5ee9b5", "#fbbf24"],
  amber: "#ffd166",
  amberSoft: "#ffe08a",
  amberDeep: "#fbbf4d",
  amberTint: "#3a2c12",
  sky: "#7dd3fc",
});

const nord = tokensFrom({
  scheme: "dark",
  background: "#2e3440",
  foreground: "#eceff4",
  card: "#3b4252",
  popover: "#434c5e",
  primary: "#88c0d0",
  primaryForeground: "#14202b",
  secondary: "#434c5e",
  muted: "#3b4252",
  mutedForeground: "#e5e9f0",
  accent: "#4c566a",
  accentForeground: "#eceff4",
  destructive: "#ffc2b8",
  border: "#4c566a",
  input: "#4c566a",
  sidebar: "#2e3440",
  sidebarAccent: "#434c5e",
  sidebarAccentForeground: "#eceff4",
  sidebarBorder: "#3b4252",
  gain: "#c6e2b0",
  gainSoft: "#d5edc4",
  gainDeep: "#b7d7a2",
  gainTint: "#2a3830",
  loss: "#ffc2b8",
  lossSoft: "#ffd4cc",
  lossDeep: "#ffb0a4",
  charts: ["#88c0d0", "#8fbcbb", "#b48ead", "#c6e2b0", "#ebcb8b"],
  amber: "#ffd166",
  amberSoft: "#ffe08a",
  amberDeep: "#ebcb8b",
  amberTint: "#3a3424",
  sky: "#88c0d0",
});

const solarized = tokensFrom({
  scheme: "light",
  background: "#fdf6e3",
  foreground: "#073642",
  card: "#fffdf8",
  popover: "#fffdf8",
  primary: "#1a6ca3",
  secondary: "#eee8d5",
  secondaryForeground: "#073642",
  muted: "#f3ecd8",
  mutedForeground: "#5c6f76",
  accent: "#eee8d5",
  accentForeground: "#073642",
  destructive: "#c4291c",
  border: "#e4dcc4",
  input: "#ddd4b8",
  sidebar: "#f7f0e0",
  sidebarAccent: "#eee8d5",
  sidebarAccentForeground: "#073642",
  sidebarBorder: "#e4dcc4",
  gain: "#4d7c0f",
  gainSoft: "#3f6a00",
  gainDeep: "#3a6200",
  gainTint: "#e5f0c8",
  loss: "#c4291c",
  lossSoft: "#be3030",
  lossDeep: "#a32020",
  charts: ["#1a6ca3", "#2aa198", "#6c71c4", "#4d7c0f", "#cb4b16"],
  amber: "#92400e",
  amberSoft: "#9a3412",
  amberDeep: "#7c2d12",
  amberTint: "#f8e6c8",
  sky: "#1d6fa8",
});

const dracula = tokensFrom({
  scheme: "dark",
  background: "#282a36",
  foreground: "#f8f8f2",
  card: "#343746",
  popover: "#3d4054",
  primary: "#bd93f9",
  primaryForeground: "#1c1428",
  secondary: "#44475a",
  muted: "#343746",
  mutedForeground: "#d6d6e4",
  accent: "#44475a",
  accentForeground: "#f8f8f2",
  destructive: "#ffb1b1",
  border: "#5a5d72",
  input: "#6272a4",
  sidebar: "#21222c",
  sidebarAccent: "#44475a",
  sidebarAccentForeground: "#f8f8f2",
  sidebarBorder: "#343746",
  gain: "#6ef0a4",
  gainSoft: "#9af6c0",
  gainDeep: "#50fa7b",
  gainTint: "#143024",
  loss: "#ff8b8b",
  lossSoft: "#ffb1b1",
  lossDeep: "#ff8b8b",
  charts: ["#bd93f9", "#8be9fd", "#ff79c6", "#6ef0a4", "#ffb86c"],
  amber: "#ffd166",
  amberSoft: "#ffe08a",
  amberDeep: "#ffb86c",
  amberTint: "#3a3018",
  sky: "#8be9fd",
  series: {
    ...DARK_SERIES,
    "--series-cyan": "#8be9fd",
    "--series-pink": "#ff79c6",
    "--series-purple": "#bd93f9",
    "--series-orange": "#ffb86c",
  },
});

const contrast = tokensFrom({
  scheme: "dark",
  background: "#000000",
  foreground: "#ffffff",
  card: "#0c0c0c",
  popover: "#141414",
  primary: "#ffe14a",
  primaryForeground: "#000000",
  secondary: "#1a1a1a",
  muted: "#161616",
  mutedForeground: "#ededed",
  accent: "#1a1a1a",
  accentForeground: "#ffffff",
  destructive: "#ff6b6b",
  border: "#ffffff",
  input: "#ffffff",
  sidebar: "#000000",
  sidebarAccent: "#1a1a1a",
  sidebarAccentForeground: "#ffffff",
  sidebarBorder: "#ffffff",
  gain: "#3dff9a",
  gainSoft: "#7dffc0",
  gainDeep: "#00e676",
  gainTint: "#003318",
  loss: "#ff7a7a",
  lossSoft: "#ffb1b1",
  lossDeep: "#ff5c5c",
  charts: ["#ffe14a", "#5ce1ff", "#d7b4ff", "#3dff9a", "#ff9a3c"],
  amber: "#ffe14a",
  amberSoft: "#fff1a8",
  amberDeep: "#ffd000",
  amberTint: "#332b00",
  sky: "#5ce1ff",
  shadow: "0 0 0 1px rgba(255, 255, 255, 0.45)",
  series: {
    "--series-blue": "#5ce1ff",
    "--series-violet": "#d7b4ff",
    "--series-amber": "#ffe14a",
    "--series-rose": "#ff7a7a",
    "--series-cyan": "#5ce1ff",
    "--series-pink": "#ff9ad5",
    "--series-indigo": "#b8c0ff",
    "--series-orange": "#ff9a3c",
    "--series-lime": "#d6ff4a",
    "--series-slate": "#e8e8e8",
    "--series-sky": "#9ae6ff",
    "--series-purple": "#d7b4ff",
    "--series-fuchsia": "#ff9ad5",
    "--series-teal": "#5ce1ff",
    "--series-leaf": "#3dff9a",
    "--series-gold": "#ffe14a",
    "--series-emerald": "#3dff9a",
  },
});

const sepia = tokensFrom({
  scheme: "light",
  background: "#f3eadf",
  foreground: "#2c2118",
  card: "#fffaf3",
  popover: "#fffaf3",
  primary: "#9a3412",
  secondary: "#efe4d4",
  secondaryForeground: "#2c2118",
  muted: "#efe4d4",
  mutedForeground: "#6b5344",
  accent: "#f3e2d0",
  accentForeground: "#6b2d12",
  destructive: "#b42318",
  border: "#e0d0be",
  input: "#d4c2ac",
  sidebar: "#f6efe6",
  sidebarAccent: "#efe4d4",
  sidebarAccentForeground: "#2c2118",
  sidebarBorder: "#e0d0be",
  gain: "#0e7040",
  gainSoft: "#0c6e4a",
  gainDeep: "#0a5c3c",
  gainTint: "#dceee4",
  loss: "#b42318",
  lossSoft: "#c23333",
  lossDeep: "#9a1c14",
  charts: ["#9a3412", "#1d6f8a", "#8a5a2b", "#0e7040", "#b45309"],
  amber: "#92400e",
  amberSoft: "#9a3412",
  amberDeep: "#7c2d12",
  amberTint: "#f8e6c8",
  sky: "#1d6fa8",
});

export const CURATED_THEMES: Partial<Record<ThemeId, ThemeTokens>> = {
  midnight,
  nord,
  solarized,
  dracula,
  contrast,
  sepia,
};

export const THEME_SCHEME: Record<Exclude<ThemeId, "system">, Scheme> = {
  light: "light",
  dark: "dark",
  midnight: "dark",
  nord: "dark",
  solarized: "light",
  dracula: "dark",
  contrast: "dark",
  sepia: "light",
};

/** Preview swatches. Light and dark mirror globals.css (after the AA gain/loss tweak). */
export const THEME_PREVIEW: Record<Exclude<ThemeId, "system">, ThemePreview> = {
  light: {
    background: "#eef1f7",
    card: "#ffffff",
    foreground: "#1c2033",
    muted: "#5c6784",
    primary: "#3e69d6",
    border: "#d5dbe9",
    gain: "#0e7a53",
    loss: "#c23333",
    sidebar: "#ffffff",
  },
  dark: {
    background: "#0f1729",
    card: "#17223a",
    foreground: "#e9eefb",
    muted: "#93a4c9",
    primary: "#5b8cff",
    border: "#2a3a5e",
    gain: "#34d399",
    loss: "#ff7a8a",
    sidebar: "#0b1223",
  },
  midnight: previewFrom(midnight),
  nord: previewFrom(nord),
  solarized: previewFrom(solarized),
  dracula: previewFrom(dracula),
  contrast: previewFrom(contrast),
  sepia: previewFrom(sepia),
};

function previewFrom(tokens: ThemeTokens): ThemePreview {
  return {
    background: tokens["--background"]!,
    card: tokens["--card"]!,
    foreground: tokens["--foreground"]!,
    muted: tokens["--muted-foreground"]!,
    primary: tokens["--primary"]!,
    border: tokens["--border"]!,
    gain: tokens["--color-emerald-400"]!,
    loss: tokens["--color-red-400"]!,
    sidebar: tokens["--sidebar"]!,
  };
}

export type AccentSwatch = {
  id: Exclude<AccentId, "default" | "custom">;
  light: string;
  dark: string;
};

/** Darker on light canvases, brighter on dark canvases, each with AA button text. */
export const ACCENT_SWATCHES: readonly AccentSwatch[] = [
  { id: "blue", light: "#3e69d6", dark: "#9db6ff" },
  { id: "indigo", light: "#4338ca", dark: "#a5b4fc" },
  { id: "violet", light: "#6d28d9", dark: "#c4b5fd" },
  { id: "teal", light: "#0f766e", dark: "#5eead4" },
  { id: "green", light: "#047857", dark: "#6ee7b7" },
  { id: "amber", light: "#b45309", dark: "#fcd34d" },
  { id: "rose", light: "#be123c", dark: "#fda4af" },
  { id: "orange", light: "#c2410c", dark: "#fdba74" },
];

export function accentHex(id: AccentSwatch["id"], scheme: Scheme): string {
  const swatch = ACCENT_SWATCHES.find((item) => item.id === id);
  if (!swatch) return scheme === "dark" ? "#9db6ff" : "#3e69d6";
  return scheme === "dark" ? swatch.dark : swatch.light;
}

/**
 * Blue/orange gain and loss that clears 4.5:1 on every light canvas and every dark canvas
 * in this set (including Nord's mid card and sepia's warm paper).
 */
export const COLORBLIND_VARS: Record<Scheme, ThemeTokens> = {
  light: {
    "--color-emerald-300": "#1e40af",
    "--color-emerald-400": "#1d4ed8",
    "--color-emerald-500": "#1d4ed8",
    "--color-emerald-600": "#1e3a8a",
    "--color-emerald-950": "#dbe7ff",
    "--color-red-300": "#a33a08",
    "--color-red-400": "#b5440a",
    "--color-red-500": "#9c3d0c",
    "--series-green": "#1d4ed8",
    "--series-red": "#b5440a",
  },
  dark: {
    "--color-emerald-300": "#dbe7ff",
    "--color-emerald-400": "#9ec5ff",
    "--color-emerald-500": "#9ec5ff",
    "--color-emerald-600": "#b7d0ff",
    "--color-emerald-950": "#10243f",
    "--color-red-300": "#ffe0c2",
    "--color-red-400": "#ffc085",
    "--color-red-500": "#ffb066",
    "--series-green": "#9ec5ff",
    "--series-red": "#ffc085",
  },
};

export function accentVars(hex: string): ThemeTokens {
  const fg = pickForeground(hex);
  return {
    "--primary": hex,
    "--primary-foreground": fg,
    "--ring": hex,
    "--chart-1": hex,
    "--sidebar-primary": hex,
    "--sidebar-primary-foreground": fg,
    "--sidebar-ring": hex,
    "--accent": `color-mix(in oklab, ${hex} 16%, var(--card))`,
    "--accent-foreground": "var(--foreground)",
    "--sidebar-accent": `color-mix(in oklab, ${hex} 20%, var(--sidebar))`,
    "--sidebar-accent-foreground": "var(--foreground)",
  };
}

const managed = new Set<string>();
for (const tokens of Object.values(CURATED_THEMES)) {
  if (!tokens) continue;
  for (const key of Object.keys(tokens)) managed.add(key);
}
for (const key of Object.keys(accentVars("#3e69d6"))) managed.add(key);
for (const key of Object.keys(COLORBLIND_VARS.dark)) managed.add(key);

/** Every custom property apply() may set, so switching back to light/dark clears it. */
export const MANAGED_STYLE_VARS: readonly string[] = [...managed];
