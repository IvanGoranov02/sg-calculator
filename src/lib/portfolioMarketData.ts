/**
 * Server-only: batch Yahoo quotes + dividend metrics for portfolio rows.
 * Order: T212-mapped tickers → stored symbolYahoo → EU suffix fallbacks → Yahoo search.
 * Prefer T212 broker price only when Yahoo is missing, mismatched, or a trap.
 */

import YahooFinance from "yahoo-finance2";

import { mapInvestorMetrics } from "@/lib/mapInvestorMetrics";
import { normalizeYahooDividendYieldToDecimal } from "@/lib/format";
import { dividendRateToMajorUnits, normalizePortfolioCurrency, normalizeQuotePrice, isPenceQuoteCurrency } from "@/lib/portfolioFx";
import {
  buildBlockedYahooSymbols,
  isBlockedYahooSymbol,
  dipVs200dForBrokerPrice,
  pickBestQuoteRow,
  searchQueryForPortfolioSymbol,
  shouldPreferBrokerPrice,
} from "@/lib/portfolioQuoteResolve";
import { extractDividendPayDate, extractExDividendDate } from "@/lib/calendarEvents";
import {
  exDividendDatesFromYahooChart,
  growthPillsFromDividendEvents,
  resolveUpcomingDividendCurrency,
} from "@/lib/portfolioDividends";
import type { GrowthPills } from "@/lib/growthPills";
import {
  parseT212Ticker,
  t212QuoteCurrency,
  t212TickerToYahooCandidates,
  germanListingYahooSymbols,
  usListingForEuYahooSymbol,
} from "@/lib/t212Ticker";

const yahooFinance = new YahooFinance({
  suppressNotices: ["ripHistorical", "yahooSurvey"],
});

export type PortfolioQuoteRow = {
  symbol: string;
  /** Yahoo symbol used to fetch this row (may differ from portfolio key, e.g. AMZD-EQ → AMZ.DE). */
  resolvedYahooSymbol?: string;
  name: string;
  price: number;
  currency: string;
  dividendYield: number | null;
  dividendRate: number | null;
  /** Currency of the annual dividend rate, independent of a broker-overridden price. */
  dividendCurrency?: string;
  /** US listing the dividend figures were copied from, for an EU line of a US company (NVD.DE → NVDA). */
  dividendSymbol?: string;
  changePercent: number;
  /** 200-day moving average from Yahoo, when available. */
  twoHundredDayAverage: number | null;
  /** (price - sma200) / sma200 * 100; null if SMA missing. Negative = trading below trend (a dip). */
  dipVsSma200Pct: number | null;
  /** Next earnings date (ISO yyyy-mm-dd) from Yahoo calendar, when available. */
  nextEarnings: string | null;
  /** Next ex-dividend date (ISO yyyy-mm-dd) from Yahoo calendar, when available. */
  exDividendDate?: string | null;
  /** Next dividend pay date (ISO yyyy-mm-dd) from Yahoo calendar, when available. */
  dividendPayDate?: string | null;
  /** Latest cash dividend per share (major units, not pence). */
  lastDividendPerShare?: number | null;
  /** Currency of the latest cash dividend when resolved before a broker price override. */
  lastDividendCurrency?: string;
  /** Date tied to `lastDividendPerShare` (ISO yyyy-mm-dd), when Yahoo publishes one. */
  lastDividendDate?: string | null;
  /** GICS-style sector from Yahoo assetProfile, when available. */
  sector: string | null;
  /** True when price comes from the broker sync rather than Yahoo. */
  fromBroker?: boolean;
};

/** Next upcoming (or most recent) earnings date from a Yahoo quoteSummary calendarEvents block. */
function pickNextEarnings(qs: Record<string, unknown> | null): string | null {
  if (!qs) return null;
  const ce = qs.calendarEvents as { earnings?: { earningsDate?: Array<Date | string> } } | undefined;
  const dates = ce?.earnings?.earningsDate;
  if (!Array.isArray(dates) || dates.length === 0) return null;
  const parsed = dates
    .map((x) => (x instanceof Date ? x : new Date(x)))
    .filter((d) => !Number.isNaN(d.getTime()));
  if (parsed.length === 0) return null;
  const t0 = Date.now() - 86_400_000;
  const upcoming = parsed.filter((d) => d.getTime() >= t0).sort((a, b) => a.getTime() - b.getTime());
  const pick = upcoming[0] ?? parsed[parsed.length - 1];
  return pick.toISOString().slice(0, 10);
}

function finiteNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function isoDateOnly(value: unknown): string | null {
  if (value == null || value === "") return null;
  const d = value instanceof Date ? value : new Date(value as string | number);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/** Previous cash dividend from quote / quoteSummary (already fetched for portfolio rows). */
function readLastDividend(
  raw: Record<string, unknown>,
  qs: Record<string, unknown> | null,
): { perShare: number | null; date: string | null } {
  const dks = (qs?.defaultKeyStatistics ?? null) as Record<string, unknown> | null;
  const sd = (qs?.summaryDetail ?? null) as Record<string, unknown> | null;
  const perShare =
    finiteNumber(dks?.lastDividendValue) ??
    finiteNumber(raw.lastDividendValue) ??
    finiteNumber(sd?.lastDividendValue);
  const date =
    isoDateOnly(dks?.lastDividendDate) ??
    isoDateOnly(raw.lastDividendDate) ??
    isoDateOnly(sd?.lastDividendDate);
  return { perShare: perShare != null && perShare > 0 ? perShare : null, date };
}

/** Build candidate Yahoo tickers for a stored portfolio symbol (often T212-derived). */
function buildYahooSymbolCandidates(portfolioSymbol: string): string[] {
  const u = portfolioSymbol.trim().toUpperCase();
  const out: string[] = [];
  const add = (s: string) => {
    const x = s.trim();
    if (x && !out.includes(x)) out.push(x);
  };

  add(u);
  if (u.endsWith("-EQ")) {
    const base = u.slice(0, -3);
    add(base);
    if (base.length >= 5 && base.endsWith("A")) {
      add(`${base.slice(0, -1)}.AS`);
    }
    if (/^FB2AD$/i.test(base)) {
      for (const s of germanListingYahooSymbols("FB2A")) add(s);
    }
    if (/^ABEAD$/i.test(base)) {
      for (const s of germanListingYahooSymbols("ABEA")) add(s);
    }
    for (const suf of [
      ".DE",
      ".L",
      ".PA",
      ".AS",
      ".SW",
      ".MI",
      ".F",
      ".BR",
      ".ST",
      ".OL",
      ".VI",
      ".XD",
      ".XC",
    ]) {
      add(base + suf);
    }
    if (base.length > 2 && /[A-Z]D$/.test(base)) {
      add(base.slice(0, -1));
      if (/^FB2AD$/i.test(base)) {
        for (const s of germanListingYahooSymbols("FB2A")) add(s);
      }
      if (/^ABEAD$/i.test(base)) {
        for (const s of germanListingYahooSymbols("ABEA")) add(s);
      }
    }
  } else if (/^FB2AD$/i.test(u)) {
    for (const s of germanListingYahooSymbols("FB2A")) add(s);
  } else if (/^ABEAD$/i.test(u)) {
    for (const s of germanListingYahooSymbols("ABEA")) add(s);
  }

  return out;
}

/** Try Yahoo in a stable order: T212 mapping → UI symbol → heuristics. */
function buildOrderedCandidates(
  symbolYahoo: string,
  symbolT212: string | null,
  holdingCurrency: string | null,
  blocked: Set<string>,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (s: string) => {
    const x = s.trim().toUpperCase();
    if (!x || seen.has(x) || isBlockedYahooSymbol(x, blocked)) return;
    seen.add(x);
    out.push(x);
  };

  if (symbolT212) {
    for (const c of t212TickerToYahooCandidates(symbolT212, holdingCurrency)) {
      push(c);
    }
  }

  push(symbolYahoo.trim().toUpperCase());
  for (const c of buildYahooSymbolCandidates(symbolYahoo)) {
    push(c);
  }

  const parsedT212 = symbolT212 ? parseT212Ticker(symbolT212) : null;
  if (parsedT212?.isNonUsListing) {
    const base = parsedT212.base;
    return out.filter((sym) => sym !== base && !isBlockedYahooSymbol(sym, blocked));
  }

  return out;
}

export function rawQuoteToRow(
  portfolioKey: string,
  resolvedYahoo: string,
  raw: Record<string, unknown>,
  qs: Record<string, unknown> | null,
): PortfolioQuoteRow | null {
  if (raw.quoteType === "NONE") return null;
  const rawPrice = Number(raw.regularMarketPrice ?? 0);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;

  const metrics = mapInvestorMetrics(raw, qs);
  const rawCurrency = typeof raw.currency === "string" ? raw.currency : metrics.currency;
  const normalized = normalizeQuotePrice(rawPrice, rawCurrency);
  const price = normalized.price;
  const currency = normalized.currency;

  const pct = Number(raw.regularMarketChangePercent ?? 0);
  const yieldDec = normalizeYahooDividendYieldToDecimal(metrics.dividendYield);
  const smaRaw = metrics.twoHundredDayAverage;
  const sma =
    smaRaw != null && isPenceQuoteCurrency(rawCurrency) ? smaRaw / 100 : smaRaw;
  const dipVsSma200Pct =
    sma != null && sma !== 0 && Number.isFinite(price) ? ((price - sma) / sma) * 100 : null;

  const dividendRate = dividendRateToMajorUnits(metrics.dividendRate, rawPrice, rawCurrency);

  const lastDividend = readLastDividend(raw, qs);
  let lastDividendPerShare = lastDividend.perShare;
  if (lastDividendPerShare != null && isPenceQuoteCurrency(rawCurrency)) {
    lastDividendPerShare = lastDividendPerShare / 100;
  }

  const summaryDetail = (qs?.summaryDetail ?? null) as Record<string, unknown> | null;

  const row: PortfolioQuoteRow = {
    symbol: portfolioKey,
    resolvedYahooSymbol: resolvedYahoo,
    name: String(raw.longName ?? raw.shortName ?? portfolioKey),
    price,
    currency,
    dividendYield: yieldDec,
    dividendRate,
    dividendCurrency: currency,
    changePercent: Number.isFinite(pct) ? pct : 0,
    twoHundredDayAverage: sma,
    dipVsSma200Pct,
    nextEarnings: pickNextEarnings(qs),
    exDividendDate:
      extractExDividendDate(qs) ??
      isoDateOnly(summaryDetail?.exDividendDate) ??
      isoDateOnly(raw.exDividendDate),
    dividendPayDate: extractDividendPayDate(qs) ?? isoDateOnly(raw.dividendDate),
    lastDividendPerShare,
    lastDividendDate: lastDividend.date,
    sector: pickSector(qs),
  };

  return row;
}

function pickSector(qs: Record<string, unknown> | null): string | null {
  const ap = (qs as { assetProfile?: { sector?: unknown } } | null)?.assetProfile;
  const s = ap?.sector;
  return typeof s === "string" && s.trim() ? s.trim() : null;
}

type QuoteRowWithType = PortfolioQuoteRow & { quoteType?: string | null };

async function tryQuoteSymbol(portfolioKey: string, yahooSym: string): Promise<QuoteRowWithType | null> {
  try {
    const [q, qs] = await Promise.all([
      yahooFinance.quote(yahooSym),
      yahooFinance
        .quoteSummary(yahooSym, {
          modules: [
            "summaryDetail",
            "financialData",
            "defaultKeyStatistics",
            "price",
            "calendarEvents",
            "assetProfile",
          ],
        })
        .catch(() => null),
    ]);
    const raw = Array.isArray(q) ? q[0] : q;
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const row = rawQuoteToRow(portfolioKey, yahooSym, r, qs as Record<string, unknown> | null);
    if (!row) return null;
    return { ...row, quoteType: typeof r.quoteType === "string" ? r.quoteType : null };
  } catch {
    return null;
  }
}

async function searchFallbackQuote(
  portfolioKey: string,
  symbolT212: string | null,
  holdingCurrency: string | null,
  blocked: Set<string>,
): Promise<QuoteRowWithType | null> {
  const parsed = symbolT212 ? parseT212Ticker(symbolT212) : null;
  if (parsed?.isNonUsListing) {
    const query = searchQueryForPortfolioSymbol(portfolioKey, symbolT212, holdingCurrency);
    if (!query) return null;
    try {
      const r = await yahooFinance.search(query, { quotesCount: 14, newsCount: 0 });
      const rows: QuoteRowWithType[] = [];
      for (const hit of r.quotes ?? []) {
        if (typeof hit !== "object" || hit === null || !("symbol" in hit)) continue;
        const h = hit as { symbol?: string; quoteType?: string };
        const sym = typeof h.symbol === "string" ? h.symbol : "";
        if (!sym || isBlockedYahooSymbol(sym, blocked)) continue;
        const qt = h.quoteType ?? "";
        if (qt !== "EQUITY" && qt !== "ETF" && qt !== "MUTUALFUND") continue;
        const row = await tryQuoteSymbol(portfolioKey, sym);
        if (row) rows.push(row);
      }
      return pickBestQuoteRow(rows, holdingCurrency, symbolT212, blocked);
    } catch {
      return null;
    }
  }

  const query = searchQueryForPortfolioSymbol(portfolioKey, symbolT212, holdingCurrency);
  if (!query) return null;
  try {
    const r = await yahooFinance.search(query, { quotesCount: 14, newsCount: 0 });
    const rows: QuoteRowWithType[] = [];
    for (const hit of r.quotes ?? []) {
      if (typeof hit !== "object" || hit === null || !("symbol" in hit)) continue;
      const h = hit as { symbol?: string; quoteType?: string };
      const sym = typeof h.symbol === "string" ? h.symbol : "";
      if (!sym || isBlockedYahooSymbol(sym, blocked)) continue;
      const qt = h.quoteType ?? "";
      if (qt !== "EQUITY" && qt !== "ETF" && qt !== "MUTUALFUND") continue;
      const row = await tryQuoteSymbol(portfolioKey, sym);
      if (row) rows.push(row);
    }
    return pickBestQuoteRow(rows, holdingCurrency, symbolT212, blocked);
  } catch {
    return null;
  }
}

export function mergeBrokerQuote(
  portfolioSymbol: string,
  best: QuoteRowWithType | null,
  broker: { price: number; currency: string },
): PortfolioQuoteRow {
  const brokerCcy = normalizePortfolioCurrency(broker.currency);
  const dip = dipVs200dForBrokerPrice(
    { price: broker.price, currency: brokerCcy },
    best
      ? { currency: best.currency, twoHundredDayAverage: best.twoHundredDayAverage }
      : null,
  );
  return {
    symbol: portfolioSymbol,
    resolvedYahooSymbol: best?.resolvedYahooSymbol,
    name: best?.name ?? portfolioSymbol,
    price: broker.price,
    currency: brokerCcy,
    dividendYield: best?.dividendYield ?? null,
    dividendRate: best?.dividendRate ?? null,
    dividendCurrency: best ? best.dividendCurrency ?? best.currency : undefined,
    // The broker has no session change; borrow it from the matched Yahoo listing when there is one.
    changePercent: best != null && Number.isFinite(best.changePercent) ? best.changePercent : 0,
    twoHundredDayAverage: dip.twoHundredDayAverage,
    dipVsSma200Pct: dip.dipVsSma200Pct,
    nextEarnings: best?.nextEarnings ?? null,
    exDividendDate: best?.exDividendDate ?? null,
    dividendPayDate: best?.dividendPayDate ?? null,
    lastDividendPerShare: best?.lastDividendPerShare ?? null,
    lastDividendCurrency: best?.lastDividendPerShare != null
      ? resolveUpcomingDividendCurrency(best.resolvedYahooSymbol ?? portfolioSymbol, best.lastDividendPerShare, best)
      : undefined,
    lastDividendDate: best?.lastDividendDate ?? null,
    sector: best?.sector ?? null,
    fromBroker: true,
  };
}

async function fetchOnePortfolioQuote(
  portfolioSymbol: string,
  symbolT212: string | null,
  holdingCurrency: string | null,
  brokerPrice: number | null,
  brokerCurrency: string | null,
  brokerFirst: boolean,
): Promise<PortfolioQuoteRow | null> {
  const blocked = buildBlockedYahooSymbols(portfolioSymbol, symbolT212);
  const quoteCurrency = t212QuoteCurrency(symbolT212, holdingCurrency ?? "USD");
  const broker =
    brokerPrice != null && Number.isFinite(brokerPrice) && brokerPrice > 0
      ? normalizeQuotePrice(brokerPrice, brokerCurrency ?? holdingCurrency)
      : null;

  const candidates = buildOrderedCandidates(portfolioSymbol, symbolT212, quoteCurrency, blocked);
  const rows: QuoteRowWithType[] = [];
  // Promise.all retains candidate order even when later requests finish first.
  for (let i = 0; i < candidates.length; i += 3) {
    const batch = await Promise.all(
      candidates.slice(i, i + 3).map((c) => tryQuoteSymbol(portfolioSymbol, c)),
    );
    for (const row of batch) if (row) rows.push(row);
  }

  let best = pickBestQuoteRow(rows, quoteCurrency, symbolT212, blocked);
  if (!best) {
    best = await searchFallbackQuote(portfolioSymbol, symbolT212, quoteCurrency, blocked);
  }

  if (
    broker &&
    shouldPreferBrokerPrice(best, broker, holdingCurrency, symbolT212, blocked, {
      brokerFirst,
    })
  ) {
    return mergeBrokerQuote(portfolioSymbol, best, broker);
  }

  if (best) {
    const { quoteType: _qt, ...row } = best;
    return row;
  }

  return null;
}

export type PortfolioHoldingQuoteKey = {
  symbolYahoo: string;
  symbolT212: string | null;
  currency?: string | null;
  brokerPrice?: number | null;
  /** When `t212`, prefer broker price so MV matches Trading 212 after sync. */
  source?: string | null;
};

export async function fetchPortfolioQuotesForHoldings(
  holdings: PortfolioHoldingQuoteKey[],
  options: { includeDividends?: boolean } = {},
): Promise<Record<string, PortfolioQuoteRow | null>> {
  const metaByYahoo = new Map<
    string,
    {
      symbolT212: string | null;
      currency: string | null;
      brokerPrice: number | null;
      brokerFirst: boolean;
    }
  >();
  for (const h of holdings) {
    const k = h.symbolYahoo.trim().toUpperCase();
    if (!k) continue;
    const prev = metaByYahoo.get(k);
    const brokerPrice =
      h.brokerPrice != null && Number.isFinite(h.brokerPrice) && h.brokerPrice > 0
        ? h.brokerPrice
        : null;
    const brokerFirst = h.source === "t212";
    if (!prev) {
      metaByYahoo.set(k, {
        symbolT212: h.symbolT212 ?? null,
        currency: h.currency ?? null,
        brokerPrice,
        brokerFirst,
      });
    } else {
      if (!prev.symbolT212 && h.symbolT212) prev.symbolT212 = h.symbolT212;
      if (!prev.currency && h.currency) prev.currency = h.currency;
      if (brokerPrice != null) prev.brokerPrice = brokerPrice;
      if (brokerFirst) prev.brokerFirst = true;
    }
  }

  const uniq = [...metaByYahoo.keys()];
  const out: Record<string, PortfolioQuoteRow | null> = Object.fromEntries(uniq.map((s) => [s, null]));

  await Promise.all(
    uniq.map(async (sym) => {
      const meta = metaByYahoo.get(sym)!;
      out[sym] = await fetchOnePortfolioQuote(
        sym,
        meta.symbolT212,
        meta.currency,
        meta.brokerPrice,
        meta.currency,
        meta.brokerFirst,
      );
    }),
  );

  if (options.includeDividends !== false) {
    await adoptUsListingDividends(out);
    await enrichTrailingDividends(out);
  }
  return out;
}

/** Sum positive cash events in the trailing 365 days, expressed in major currency units. */
export function trailing365DividendSum(chartResult: unknown, currency: string, now: Date): number {
  const events = (chartResult as { events?: { dividends?: unknown } } | null)?.events?.dividends;
  if (!events || typeof events !== "object") return 0;
  const cutoff = now.getTime() - 365 * 86_400_000;
  let sum = 0;
  for (const event of Object.values(events)) {
    if (!event || typeof event !== "object") continue;
    const { date, amount } = event as { date?: unknown; amount?: unknown };
    const time = date instanceof Date ? date.getTime()
      : typeof date === "number" ? (date < 1e12 ? date * 1000 : date)
      : typeof date === "string" ? Date.parse(date) : NaN;
    if (time >= cutoff && time <= now.getTime() && typeof amount === "number" && Number.isFinite(amount) && amount > 0) {
      sum += amount;
    }
  }
  return isPenceQuoteCurrency(currency) ? sum / 100 : sum;
}

/** Also enrich broker-merged rows, retaining the Yahoo listing's dividend currency. */
async function enrichTrailingDividends(rows: Record<string, PortfolioQuoteRow | null>): Promise<void> {
  const now = new Date();
  const dividendSymbol = (row: PortfolioQuoteRow) => row.dividendSymbol ?? row.resolvedYahooSymbol;
  const symbols = [...new Set(Object.values(rows).flatMap((row) => (row && dividendSymbol(row) ? [dividendSymbol(row)!] : [])))];
  await Promise.all(symbols.map(async (symbol) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const chart = await Promise.race([
        yahooFinance.chart(symbol, {
          period1: new Date(now.getTime() - 400 * 86_400_000),
          period2: now, interval: "1d", return: "array", events: "div",
        }),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Dividend chart timeout")), 8000); }),
      ]);
      for (const row of Object.values(rows)) {
        if (!row || dividendSymbol(row) !== symbol) continue;
        const listingCurrency = chart.meta.currency ?? row.dividendCurrency ?? row.currency;
        const sum = trailing365DividendSum(chart, listingCurrency, now);
        if (sum > 0 && sum > (row.dividendRate ?? 0)) {
          row.dividendRate = sum;
          row.dividendCurrency = normalizePortfolioCurrency(listingCurrency);
          if (row.currency === row.dividendCurrency && row.price > 0) row.dividendYield = sum / row.price;
        }
      }
    } catch {
      // Missing events or a failed chart must not discard a usable quote.
    } finally {
      if (timer) clearTimeout(timer);
    }
  }));
}

/** Dividend-per-share growth from four years of Yahoo payment history, keyed by symbol. */
export async function fetchDividendGrowthFromHistory(symbols: string[]): Promise<Record<string, GrowthPills | null>> {
  const unique = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  const out: Record<string, GrowthPills | null> = {};
  const now = new Date();
  await Promise.all(
    unique.map(async (sym) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const period1 = new Date(now.getTime() - (4 * 365 + 150) * 86_400_000);
        const chart = await Promise.race([
          yahooFinance.chart(sym, { period1, period2: now, interval: "1mo", return: "array", events: "div" }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("Dividend history timeout")), 8000);
          }),
        ]);
        out[sym] = growthPillsFromDividendEvents(chart, now);
      } catch {
        out[sym] = null;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }),
  );
  return out;
}

/** Past ex-dividend dates (Yahoo chart events) keyed by symbol. Empty when Yahoo has none. */
/**
 * An EU line of a US company (NVD.DE, FB2A.DE) pays the US company's dividend, so its
 * dividend figures are the US listing's, copied as they are: dates, per-share cash, annual
 * rate and yield. Yahoo's EU line lacks pay dates and converts the cash, and its history is
 * the same company's again. The price stays the EU line's: the holding is valued there.
 */
export function copyUsListingDividend(row: PortfolioQuoteRow, us: PortfolioQuoteRow, usSymbol: string): PortfolioQuoteRow {
  const usCurrency = normalizePortfolioCurrency(us.dividendCurrency ?? us.currency);
  return {
    ...row,
    dividendSymbol: usSymbol,
    dividendYield: us.dividendYield,
    dividendRate: us.dividendRate,
    dividendCurrency: usCurrency,
    exDividendDate: us.exDividendDate ?? null,
    dividendPayDate: us.dividendPayDate ?? null,
    lastDividendPerShare: us.lastDividendPerShare ?? null,
    lastDividendCurrency: us.lastDividendPerShare != null ? (us.lastDividendCurrency ?? usCurrency) : undefined,
    lastDividendDate: us.lastDividendDate ?? null,
  };
}

/** One US quote per company held through EU lines; rows keep their own figures when it fails. */
async function adoptUsListingDividends(rows: Record<string, PortfolioQuoteRow | null>): Promise<void> {
  const want = new Map<string, string[]>();
  for (const [key, row] of Object.entries(rows)) {
    if (!row) continue;
    const us = usListingForEuYahooSymbol(row.resolvedYahooSymbol ?? row.symbol);
    if (us) want.set(us, [...(want.get(us) ?? []), key]);
  }
  await Promise.all(
    [...want].map(async ([us, keys]) => {
      const usRow = await tryQuoteSymbol(us, us);
      if (!usRow) return;
      for (const key of keys) {
        const row = rows[key];
        if (row) rows[key] = copyUsListingDividend(row, usRow, us);
      }
    }),
  );
}

export async function fetchExDividendDateHistory(symbols: string[]): Promise<Record<string, string[]>> {
  const unique = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  const out: Record<string, string[]> = {};
  await Promise.all(
    unique.map(async (sym) => {
      out[sym] = await loadExDividendDates(sym);
    }),
  );
  return out;
}

async function loadExDividendDates(symbol: string): Promise<string[]> {
  const period2 = new Date();
  const period1 = new Date(period2);
  period1.setUTCFullYear(period1.getUTCFullYear() - 4);
  try {
    const chart = await yahooFinance.chart(symbol, {
      period1,
      period2,
      interval: "1d",
      return: "array",
      events: "div",
    });
    return exDividendDatesFromYahooChart(chart);
  } catch {
    return [];
  }
}

/** @deprecated Prefer {@link fetchPortfolioQuotesForHoldings} so T212 tickers can refine Yahoo resolution. */
export async function fetchPortfolioQuotesForSymbols(
  symbols: string[],
): Promise<Record<string, PortfolioQuoteRow | null>> {
  return fetchPortfolioQuotesForHoldings(symbols.map((symbolYahoo) => ({ symbolYahoo, symbolT212: null })));
}
