import assert from "node:assert/strict";
import { test } from "node:test";

import {
  LEGAL_OPERATOR,
  LEGAL_PATHS,
  operatorContactLines,
  STORAGE_ITEMS,
} from "@/config/legal";
import { buildAccountExport } from "@/lib/accountExport";
import { forgetStatisticsIds, trackView } from "@/lib/analytics/track";
import {
  ANALYTICS_SESSION_KEY,
  ANALYTICS_VISITOR_KEY,
  CONSENT_STORAGE_KEY,
  consentAllowsStatistics,
  parseConsent,
  serializeConsent,
  VERCEL_ATTRIBUTION_KEY,
} from "@/lib/consent";
import { EVENTS_TAB_TTL_CACHE_KEY } from "@/lib/eventsTabTtlCache";
import { APPEARANCE_STORAGE_KEY } from "@/lib/appearance/appearance";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/messages";
import { PORTFOLIO_DIVIDENDS_DAY_CACHE_KEY } from "@/lib/portfolioDividendsDayCache";
import { PORTFOLIO_HOLDINGS_TTL_CACHE_KEY } from "@/lib/portfolioHoldingsTtlCache";
import {
  DATE_FORMAT_STORAGE_KEY,
  DISPLAY_CURRENCY_STORAGE_KEY,
  SIDEBAR_PINNED_KEY,
  THEME_STORAGE_KEY,
} from "@/lib/preferences/preferences";
import { STOCK_RECENT_STORAGE_KEY } from "@/lib/stockRecentSearches";
import { WATCHLIST_SNAPSHOT_KEY } from "@/lib/watchlistSnapshot";
import { watchlistStorageKey } from "@/lib/watchlistStorage";

test("operator identity omits registration, address, and phone until they are set", () => {
  assert.equal(LEGAL_OPERATOR.bulstat, "");
  assert.equal(LEGAL_OPERATOR.address, "");
  assert.equal(LEGAL_OPERATOR.phone, "");
  assert.equal(LEGAL_OPERATOR.email, "contact@vrozex.com");
  for (const locale of ["en", "bg"] as const) {
    const lines = operatorContactLines(locale);
    assert.equal(lines.some((line) => line.value.trim() === ""), false);
    assert.equal(lines.some((line) => line.label === "ЕИК / БУЛСТАТ"), false);
    assert.equal(lines.some((line) => line.label === "Address" || line.label === "Адрес"), false);
    assert.equal(lines.some((line) => line.label === "Phone" || line.label === "Телефон"), false);
    assert.ok(lines.some((line) => line.value === "contact@vrozex.com"));
  }
});

test("storage inventory names the keys the app actually uses", () => {
  const names = new Set(STORAGE_ITEMS.map((item) => item.name));
  for (const key of [
    LOCALE_STORAGE_KEY,
    THEME_STORAGE_KEY,
    APPEARANCE_STORAGE_KEY,
    DISPLAY_CURRENCY_STORAGE_KEY,
    DATE_FORMAT_STORAGE_KEY,
    SIDEBAR_PINNED_KEY,
    watchlistStorageKey(),
    WATCHLIST_SNAPSHOT_KEY,
    STOCK_RECENT_STORAGE_KEY,
    PORTFOLIO_HOLDINGS_TTL_CACHE_KEY,
    PORTFOLIO_DIVIDENDS_DAY_CACHE_KEY,
    EVENTS_TAB_TTL_CACHE_KEY,
    CONSENT_STORAGE_KEY,
    ANALYTICS_VISITOR_KEY,
    ANALYTICS_SESSION_KEY,
    VERCEL_ATTRIBUTION_KEY,
  ]) {
    assert.ok(names.has(key), key);
  }
});

test("statistics storage requires consent and speed insights store nothing", () => {
  const statistics = STORAGE_ITEMS.filter((item) => item.category === "statistics");
  assert.ok(statistics.length >= 2);
  for (const item of statistics) assert.equal(item.requiresConsent, true, item.id);
  const speed = STORAGE_ITEMS.find((item) => item.id === "speed-insights");
  assert.ok(speed);
  assert.equal(speed.kind, "none");
  assert.equal(speed.requiresConsent, false);
  const web = STORAGE_ITEMS.find((item) => item.id === "vercel-web");
  assert.equal(web?.kind, "none");
  assert.equal(web?.requiresConsent, false);
  assert.match(LEGAL_PATHS.join(","), /\/cookies/);
});

test("consent defaults to off and a reject choice stays off", () => {
  assert.equal(consentAllowsStatistics(null), false);
  assert.equal(consentAllowsStatistics("{"), false);
  assert.equal(consentAllowsStatistics(JSON.stringify({ version: 1, statistics: "yes" })), false);
  const rejected = serializeConsent(false, new Date("2026-12-14T00:00:00.000Z"));
  assert.equal(consentAllowsStatistics(rejected), false);
  assert.equal(parseConsent(rejected)?.statistics, false);
  assert.equal(consentAllowsStatistics(serializeConsent(true)), true);
  assert.equal(parseConsent(JSON.stringify({ version: 99, statistics: true, updatedAt: "x" })), null);
});

test("account export leaves out broker secrets and oauth tokens", () => {
  const file = buildAccountExport({
    exportedAt: "2026-12-14T00:00:00.000Z",
    termsVersionAccepted: "2026-12-14",
    termsAcceptedAt: "2026-12-14T00:00:00.000Z",
    profile: {
      id: "user_1",
      name: "Ada",
      email: "ada@example.com",
      emailVerified: null,
      image: null,
    },
    signInProviders: [{ provider: "google", providerAccountId: "google-1" }],
    watchlist: [],
    holdings: [],
    manualDividends: [],
    monthlyValues: [],
    accountSnapshots: [],
    trading212: {
      environment: "demo",
      accountId: "acc",
      lastSyncAt: null,
      createdAt: "2026-12-01T00:00:00.000Z",
      dividendsCache: [{ amount: 1 }],
      ordersCache: null,
      apiKeyEnc: "super-secret-key",
      apiSecretEnc: "super-secret-value",
    },
  });
  const json = JSON.stringify(file);
  assert.equal(json.includes("super-secret-key"), false);
  assert.equal(json.includes("super-secret-value"), false);
  assert.equal(json.includes("refresh_token"), false);
  assert.equal(file.trading212?.secretsIncluded, false);
  assert.equal(file.trading212?.environment, "demo");
  assert.deepEqual(file.trading212?.dividendsCache, [{ amount: 1 }]);
});

test("rejecting statistics drops in-memory visitor ids", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const items = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage,
      setTimeout: () => 1,
      clearTimeout: () => undefined,
    },
  });
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(null, { status: 204 })) as typeof fetch;
  try {
    items.set(CONSENT_STORAGE_KEY, serializeConsent(true));
    trackView("/terms");
    const first = items.get(ANALYTICS_VISITOR_KEY);
    assert.equal(typeof first, "string");
    items.delete(ANALYTICS_VISITOR_KEY);
    items.delete(ANALYTICS_SESSION_KEY);
    items.set(CONSENT_STORAGE_KEY, serializeConsent(false));
    forgetStatisticsIds();
    items.set(CONSENT_STORAGE_KEY, serializeConsent(true));
    trackView("/privacy");
    const second = items.get(ANALYTICS_VISITOR_KEY);
    assert.equal(typeof second, "string");
    assert.notEqual(second, first);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else delete (globalThis as { window?: unknown }).window;
  }
});
