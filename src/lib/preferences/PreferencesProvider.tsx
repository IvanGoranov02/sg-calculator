"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  APPEARANCE_EVENT,
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  readStoredAppearance,
  stampAppearance,
  writeStoredAppearance,
  type Appearance,
} from "@/lib/appearance/appearance";
import { applyAppearanceTo, resolveScheme } from "@/lib/appearance/apply";
import type { ThemeId } from "@/lib/appearance/themes";
import {
  DATE_FORMAT_STORAGE_KEY,
  DISPLAY_CURRENCY_STORAGE_KEY,
  type DateFormat,
  type DisplayCurrency,
  readStoredDateFormat,
  readStoredDisplayCurrency,
} from "@/lib/preferences/preferences";

const CURRENCY_EVENT = "sg-currency-changed";
const DATE_FORMAT_EVENT = "sg-date-format-changed";

function subscribeAppearance(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === APPEARANCE_STORAGE_KEY || event.key === "sg-theme-v1") onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(APPEARANCE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(APPEARANCE_EVENT, onChange);
  };
}

function subscribeCurrency(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === DISPLAY_CURRENCY_STORAGE_KEY) onChange();
  };
  const onLocal = () => onChange();
  window.addEventListener("storage", onStorage);
  window.addEventListener(CURRENCY_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CURRENCY_EVENT, onLocal);
  };
}

function subscribeDateFormat(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === DATE_FORMAT_STORAGE_KEY) onChange();
  };
  const onLocal = () => onChange();
  window.addEventListener("storage", onStorage);
  window.addEventListener(DATE_FORMAT_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(DATE_FORMAT_EVENT, onLocal);
  };
}

function subscribePrefersDark(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function readPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

type PreferencesContextValue = {
  appearance: Appearance;
  setAppearance: (patch: Partial<Appearance>) => void;
  replaceAppearance: (next: Appearance) => void;
  resetAppearance: () => void;
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  resolvedScheme: "light" | "dark";
  prefersDark: boolean;
  displayCurrency: DisplayCurrency;
  setDisplayCurrency: (currency: DisplayCurrency) => void;
  dateFormat: DateFormat;
  setDateFormat: (format: DateFormat) => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const appearance = useSyncExternalStore(
    subscribeAppearance,
    readStoredAppearance,
    () => DEFAULT_APPEARANCE,
  );
  const displayCurrency = useSyncExternalStore(
    subscribeCurrency,
    readStoredDisplayCurrency,
    () => "usd" as DisplayCurrency,
  );
  const dateFormat = useSyncExternalStore(
    subscribeDateFormat,
    readStoredDateFormat,
    () => "mdy" as DateFormat,
  );
  const prefersDark = useSyncExternalStore(subscribePrefersDark, readPrefersDark, () => true);

  useLayoutEffect(() => {
    const stored = readStoredAppearance();
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyAppearanceTo(document.documentElement, stored, dark);
  }, [appearance, prefersDark]);

  const setAppearance = useCallback((patch: Partial<Appearance>) => {
    const current = readStoredAppearance();
    writeStoredAppearance(stampAppearance({ ...current, ...patch }));
  }, []);

  const replaceAppearance = useCallback((next: Appearance) => {
    writeStoredAppearance(next);
  }, []);

  const resetAppearance = useCallback(() => {
    writeStoredAppearance(stampAppearance({ ...DEFAULT_APPEARANCE }));
  }, []);

  const setTheme = useCallback(
    (theme: ThemeId) => {
      setAppearance({ theme });
    },
    [setAppearance],
  );

  const setDisplayCurrency = useCallback((next: DisplayCurrency) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(DISPLAY_CURRENCY_STORAGE_KEY, next);
    window.dispatchEvent(new Event(CURRENCY_EVENT));
  }, []);

  const setDateFormat = useCallback((next: DateFormat) => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(DATE_FORMAT_STORAGE_KEY, next);
    window.dispatchEvent(new Event(DATE_FORMAT_EVENT));
  }, []);

  const value = useMemo(
    () => ({
      appearance,
      setAppearance,
      replaceAppearance,
      resetAppearance,
      theme: appearance.theme,
      setTheme,
      resolvedScheme: resolveScheme(appearance.theme, prefersDark),
      prefersDark,
      displayCurrency,
      setDisplayCurrency,
      dateFormat,
      setDateFormat,
    }),
    [
      appearance,
      setAppearance,
      replaceAppearance,
      resetAppearance,
      setTheme,
      prefersDark,
      displayCurrency,
      setDisplayCurrency,
      dateFormat,
      setDateFormat,
    ],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return ctx;
}
