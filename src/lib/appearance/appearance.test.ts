import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, it } from "node:test";

import {
  appearanceContentKey,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  parseAppearance,
  shouldKeepStoredAppearance,
  snapFontScale,
} from "@/lib/appearance/appearance";
import { cssVarsForAppearance } from "@/lib/appearance/apply";
import { buildAppearanceBootScript } from "@/lib/appearance/boot";
import { AA_TEXT, contrastRatio, pickForeground } from "@/lib/appearance/contrast";
import { ACCENT_SWATCHES, COLORBLIND_VARS, CURATED_THEMES, type ThemeTokens } from "@/lib/appearance/themes";

function extractBlock(css: string, selector: string): Record<string, string> {
  const pattern = new RegExp(`${selector}\\s*\\{([^}]+)\\}`);
  const match = pattern.exec(css);
  assert.ok(match, `missing ${selector} block`);
  const out: Record<string, string> = {};
  for (const line of match[1]!.split("\n")) {
    const color = /--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/.exec(line);
    if (color) out[`--${color[1]}`] = color[2]!.toLowerCase();
  }
  return out;
}

function assertText(name: string, color: string, surfaces: string[], min = AA_TEXT) {
  for (const surface of surfaces) {
    const ratio = contrastRatio(color, surface);
    assert.ok(
      ratio >= min,
      `${name} ${color} on ${surface} is ${ratio.toFixed(2)}:1, need ${min}:1`,
    );
  }
}

function surfacesOf(tokens: ThemeTokens): string[] {
  return [tokens["--background"]!, tokens["--card"]!, tokens["--popover"]!];
}

const TEXT_KEYS = [
  "--foreground",
  "--muted-foreground",
  "--destructive",
  "--color-emerald-300",
  "--color-emerald-400",
  "--color-emerald-500",
  "--color-emerald-600",
  "--color-red-300",
  "--color-red-400",
  "--color-red-500",
  "--color-amber-400",
] as const;

describe("appearance parsing", () => {
  it("keeps the current dark default and 120% type", () => {
    assert.equal(DEFAULT_APPEARANCE.theme, "dark");
    assert.equal(DEFAULT_APPEARANCE.fontScale, 1.2);
    assert.equal(DEFAULT_APPEARANCE.background, "gradient");
    assert.equal(parseAppearance(null, null).theme, "dark");
  });

  it("migrates the legacy light/dark key when no appearance blob exists", () => {
    assert.equal(parseAppearance(null, "light").theme, "light");
    assert.equal(parseAppearance("not-json", "light").theme, "light");
    assert.equal(parseAppearance(null, "dark").theme, "dark");
  });

  it("prefers a valid appearance blob over the legacy key", () => {
    const raw = JSON.stringify({ theme: "nord", fontScale: 1 });
    assert.equal(parseAppearance(raw, "light").theme, "nord");
    assert.equal(parseAppearance(raw, "light").fontScale, 1);
  });

  it("drops unsafe values and snaps type size to a step", () => {
    const next = normalizeAppearance({
      theme: "javascript:alert(1)",
      accent: "nope",
      customAccent: "red; background:url(https://evil)",
      fontScale: 400,
      backgroundIntensity: 900,
      fontFamily: "comic sans",
    });
    assert.equal(next.theme, "dark");
    assert.equal(next.accent, "default");
    assert.equal(next.customAccent, DEFAULT_APPEARANCE.customAccent);
    assert.equal(next.fontScale, 1.25);
    assert.equal(next.backgroundIntensity, 100);
    assert.equal(next.fontFamily, "inter");
    assert.equal(snapFontScale(0.9), 0.875);
    assert.equal(snapFontScale(1.13), 1.125);
    assert.equal(snapFontScale(120), 1.2);
  });

  it("keeps a stored appearance when a later write is older", () => {
    const stored = normalizeAppearance({ theme: "nord", updatedAt: "2026-12-14T12:00:00.000Z" });
    const older = normalizeAppearance({ theme: "light", updatedAt: "2026-12-14T11:00:00.000Z" });
    const newer = normalizeAppearance({ theme: "sepia", updatedAt: "2026-12-14T13:00:00.000Z" });
    assert.equal(shouldKeepStoredAppearance(stored, older), true);
    assert.equal(shouldKeepStoredAppearance(stored, newer), false);
    assert.equal(shouldKeepStoredAppearance(null, older), false);
  });

  it("ignores updatedAt when comparing content", () => {
    const a = normalizeAppearance({ theme: "sepia", updatedAt: "2020-01-01T00:00:00.000Z" });
    const b = { ...a, updatedAt: "2024-01-01T00:00:00.000Z" };
    assert.equal(appearanceContentKey(a), appearanceContentKey(b));
  });
});

describe("theme contrast", () => {
  const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
  const light = extractBlock(css, ":root");
  const dark = extractBlock(css, "\\.dark");

  it("scales spacing through a runtime variable so compact density can reach utilities", () => {
    assert.match(css, /--spacing:\s*var\(--app-spacing\)/);
    assert.match(css, /--app-spacing:\s*0\.25rem/);
    assert.match(css, /html\[data-density="compact"\]\s*\{[^}]*--app-spacing:\s*0\.21875rem/);
  });

  it("keeps light and dark stylesheet text at WCAG AA", () => {
    for (const [name, tokens] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      const surfaces = surfacesOf(tokens);
      for (const key of TEXT_KEYS) {
        assert.ok(tokens[key], `${name} missing ${key}`);
        assertText(`${name} ${key}`, tokens[key]!, surfaces);
      }
      assertText(`${name} primary`, tokens["--primary-foreground"]!, [tokens["--primary"]!]);
      assertText(`${name} sidebar`, tokens["--sidebar-foreground"]!, [tokens["--sidebar"]!]);
    }
  });

  it("keeps every curated theme at WCAG AA, including gain and loss", () => {
    for (const [id, tokens] of Object.entries(CURATED_THEMES)) {
      assert.ok(tokens, id);
      const surfaces = surfacesOf(tokens);
      for (const key of TEXT_KEYS) {
        assert.ok(tokens[key], `${id} missing ${key}`);
        assertText(`${id} ${key}`, tokens[key]!, surfaces);
      }
      assertText(`${id} primary`, tokens["--primary-foreground"]!, [tokens["--primary"]!]);
      assertText(`${id} sidebar`, tokens["--sidebar-foreground"]!, [tokens["--sidebar"]!]);
      assert.notEqual(tokens["--color-emerald-400"], tokens["--color-red-400"]);
    }
  });

  it("offers a blue/orange gain palette that stays AA on every canvas", () => {
    const lightSurfaces = [
      ...surfacesOf(light),
      ...surfacesOf(CURATED_THEMES.solarized!),
      ...surfacesOf(CURATED_THEMES.sepia!),
    ];
    const darkSurfaces = [
      ...surfacesOf(dark),
      ...Object.entries(CURATED_THEMES)
        .filter(([id]) => id !== "solarized" && id !== "sepia")
        .flatMap(([, tokens]) => surfacesOf(tokens!)),
    ];
    for (const key of [
      "--color-emerald-300",
      "--color-emerald-400",
      "--color-emerald-600",
      "--color-red-300",
      "--color-red-400",
      "--color-red-500",
      "--series-green",
      "--series-red",
    ] as const) {
      assertText(`colorblind light ${key}`, COLORBLIND_VARS.light[key]!, lightSurfaces);
      assertText(`colorblind dark ${key}`, COLORBLIND_VARS.dark[key]!, darkSurfaces);
    }
    assert.notEqual(COLORBLIND_VARS.light["--series-green"], light["--series-green"]);
    assert.notEqual(COLORBLIND_VARS.dark["--series-green"], dark["--series-green"]);
  });

  it("picks accent foregrounds that clear AA", () => {
    for (const swatch of ACCENT_SWATCHES) {
      for (const hex of [swatch.light, swatch.dark]) {
        assertText(swatch.id, pickForeground(hex), [hex]);
      }
    }
  });
});

describe("appearance boot script", () => {
  function run(raw: unknown, legacy?: string, prefersDark = true) {
    const styles = new Map<string, string>();
    const classes = new Set<string>(["dark"]);
    const attrs = new Map<string, string>();
    const font = { family: "", size: "" };
    const root = {
      classList: {
        add(name: string) {
          classes.add(name);
        },
        remove(name: string) {
          classes.delete(name);
        },
        toggle(name: string, on: boolean) {
          if (on) classes.add(name);
          else classes.delete(name);
        },
        contains(name: string) {
          return classes.has(name);
        },
      },
      setAttribute(name: string, value: string) {
        attrs.set(name, value);
      },
      removeAttribute(name: string) {
        attrs.delete(name);
      },
      style: {
        setProperty(name: string, value: string) {
          styles.set(name, value);
        },
        removeProperty(name: string) {
          styles.delete(name);
        },
        get fontSize() {
          return font.size;
        },
        set fontSize(value: string) {
          font.size = value;
        },
        get fontFamily() {
          return font.family;
        },
        set fontFamily(value: string) {
          font.family = value;
        },
      },
    };
    const storage = new Map<string, string>();
    if (raw != null) storage.set("sg-appearance-v1", JSON.stringify(raw));
    if (legacy) storage.set("sg-theme-v1", legacy);
    const context = vm.createContext({
      document: { documentElement: root },
      localStorage: { getItem: (key: string) => storage.get(key) ?? null },
      window: { matchMedia: () => ({ matches: prefersDark }) },
    });
    vm.runInContext(buildAppearanceBootScript(), context);
    return { classes, attrs, styles, font };
  }

  it("matches the runtime variables for curated, colorblind, and custom accent", () => {
    const cases = [
      normalizeAppearance({ theme: "midnight", fontScale: 1, background: "pattern", backgroundIntensity: 25 }),
      normalizeAppearance({ theme: "sepia", gainPalette: "colorblind", accent: "violet" }),
      normalizeAppearance({ theme: "light", accent: "custom", customAccent: "#d946ef", fontFamily: "system" }),
      normalizeAppearance({ theme: "system", density: "compact" }),
    ];
    for (const appearance of cases) {
      for (const prefersDark of [true, false]) {
        const expected = cssVarsForAppearance(appearance, prefersDark);
        const booted = run(appearance, undefined, prefersDark);
        assert.equal(booted.classes.has("dark"), expected.scheme === "dark", appearance.theme);
        assert.equal(booted.attrs.get("data-theme"), appearance.theme);
        assert.equal(booted.font.size, `${appearance.fontScale * 100}%`);
        for (const [key, value] of Object.entries(expected.vars)) {
          assert.equal(booted.styles.get(key), value, `${appearance.theme} ${key}`);
        }
      }
    }
  });

  it("still honors a legacy light theme with no appearance blob", () => {
    const booted = run(null, "light", true);
    assert.equal(booted.classes.has("dark"), false);
    assert.equal(booted.attrs.get("data-theme"), "light");
    assert.equal(booted.styles.size, 1);
    assert.equal(booted.styles.get("--bg-intensity"), "40");
    assert.equal(booted.font.size, "120%");
  });
});
