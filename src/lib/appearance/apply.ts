import type { Appearance } from "@/lib/appearance/appearance";
import { SYSTEM_FONT_STACK } from "@/lib/appearance/appearance";
import {
  accentHex,
  accentVars,
  COLORBLIND_VARS,
  CURATED_THEMES,
  MANAGED_STYLE_VARS,
  THEME_SCHEME,
  type Scheme,
  type ThemeId,
} from "@/lib/appearance/themes";
import { normalizeHex } from "@/lib/appearance/contrast";

export function resolveScheme(theme: ThemeId, prefersDark: boolean): Scheme {
  if (theme === "system") return prefersDark ? "dark" : "light";
  return THEME_SCHEME[theme];
}

export function cssVarsForAppearance(
  appearance: Appearance,
  prefersDark: boolean,
): { scheme: Scheme; vars: Record<string, string> } {
  const scheme = resolveScheme(appearance.theme, prefersDark);
  const vars: Record<string, string> = {};
  const curated = CURATED_THEMES[appearance.theme];
  if (curated) Object.assign(vars, curated);
  if (appearance.gainPalette === "colorblind") Object.assign(vars, COLORBLIND_VARS[scheme]);
  if (appearance.accent !== "default") {
    const hex =
      appearance.accent === "custom"
        ? normalizeHex(appearance.customAccent)
        : accentHex(appearance.accent, scheme);
    if (hex) Object.assign(vars, accentVars(hex));
  }
  return { scheme, vars };
}

export function applyAppearanceTo(root: HTMLElement, appearance: Appearance, prefersDark: boolean): void {
  const { scheme, vars } = cssVarsForAppearance(appearance, prefersDark);
  root.classList.toggle("dark", scheme === "dark");
  root.dataset.theme = appearance.theme;
  root.dataset.bg = appearance.background;
  root.dataset.density = appearance.density;
  root.dataset.font = appearance.fontFamily;
  root.dataset.gain = appearance.gainPalette;
  if (appearance.reduceMotion === "system") delete root.dataset.reduceMotion;
  else root.dataset.reduceMotion = appearance.reduceMotion;
  root.style.fontSize = `${appearance.fontScale * 100}%`;
  root.style.setProperty("--bg-intensity", String(appearance.backgroundIntensity));
  root.style.fontFamily = appearance.fontFamily === "system" ? SYSTEM_FONT_STACK : "";
  for (const name of MANAGED_STYLE_VARS) {
    const value = vars[name];
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
}
