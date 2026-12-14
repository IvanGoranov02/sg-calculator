/** WCAG relative luminance and contrast. Hex colors are #rgb or #rrggbb. */

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function normalizeHex(value: string): string | null {
  const raw = value.trim();
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(raw);
  if (!match) return null;
  let hex = match[1]!.toLowerCase();
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  return `#${hex}`;
}

export function relativeLuminance(hex: string): number {
  const normalized = normalizeHex(hex);
  if (!normalized) return 0;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio in the range 1–21. */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHT_FG = "#ffffff";
const DARK_FG = "#0b1020";

/** Picks white or near-black, whichever contrasts more with `background`. */
export function pickForeground(background: string): string {
  const onLight = contrastRatio(LIGHT_FG, background);
  const onDark = contrastRatio(DARK_FG, background);
  return onLight >= onDark ? LIGHT_FG : DARK_FG;
}

export const AA_TEXT = 4.5;
export const AA_UI = 3;
