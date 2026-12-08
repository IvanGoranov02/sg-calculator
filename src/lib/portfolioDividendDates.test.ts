import assert from "node:assert/strict";
import { test } from "node:test";

import { buildUpcomingPortfolioDividends } from "./portfolioDividends";
import { copyUsListingDividend, type PortfolioQuoteRow } from "./portfolioMarketData";
import { usListingForEuYahooSymbol } from "./t212Ticker";

const today = "2026-12-08";
const fx = { eurPerUsd: 0.86, gbpPerUsd: null };
const pos = (symbol: string) => ({ symbol, name: symbol, quantity: 1, currency: "USD" });

test("a coming ex-date wins over a pay date that belongs to a later dividend (TSM)", () => {
  const tsm = {
    currency: "USD",
    price: 340,
    dividendYield: 0.0113,
    dividendRate: 3.85,
    exDividendDate: "2026-12-10",
    dividendPayDate: "2027-04-08",
    lastDividendPerShare: 1.107,
    lastDividendDate: "2026-09-16",
  };
  const rows = buildUpcomingPortfolioDividends({ positions: [pos("TSM")], payments: [], quotes: { TSM: tsm }, fx, today });
  assert.equal(rows[0]?.date, "2026-12-10");
  // A normal pair (ex 2 Dec, paid 23 Dec) still shows the pay date.
  const nvda = { ...tsm, exDividendDate: "2026-12-02", dividendPayDate: "2026-12-23", lastDividendPerShare: 0.25, lastDividendDate: "2026-12-02" };
  const n = buildUpcomingPortfolioDividends({ positions: [pos("NVDA")], payments: [], quotes: { NVDA: nvda }, fx, today });
  assert.equal(n[0]?.date, "2026-12-23");
  assert.equal(n[0]?.estimated, false);
});

test("EU lines of US companies carry the US listing's dividend as is (NVD.DE)", () => {
  assert.equal(usListingForEuYahooSymbol("NVD.DE"), "NVDA");
  assert.equal(usListingForEuYahooSymbol("NVDA"), null);
  assert.equal(usListingForEuYahooSymbol("ASML.AS"), null);
  assert.equal(usListingForEuYahooSymbol("ALV.DE"), null);

  const base = { name: "NVIDIA", changePercent: 0, twoHundredDayAverage: null, dipVsSma200Pct: null, nextEarnings: null, sector: null } as const;
  // Yahoo's German line: amounts in EUR, ex-date passed, no pay date.
  const nvdDe = {
    ...base,
    symbol: "NVD.DE",
    resolvedYahooSymbol: "NVD.DE",
    price: 122.7,
    currency: "EUR",
    dividendYield: 0.0072,
    dividendRate: 0.92,
    dividendCurrency: "EUR",
    exDividendDate: "2026-12-02",
    dividendPayDate: null,
    lastDividendPerShare: 0.2306,
    lastDividendDate: "2026-12-02",
  } as PortfolioQuoteRow;
  const nvda = {
    ...base,
    symbol: "NVDA",
    resolvedYahooSymbol: "NVDA",
    price: 131,
    currency: "USD",
    dividendYield: 0.0076,
    dividendRate: 1,
    dividendCurrency: "USD",
    exDividendDate: "2026-12-02",
    dividendPayDate: "2026-12-23",
    lastDividendPerShare: 0.25,
    lastDividendDate: "2026-12-02",
  } as PortfolioQuoteRow;

  const row = copyUsListingDividend(nvdDe, nvda, "NVDA");
  assert.equal(row.price, 122.7);
  assert.equal(row.currency, "EUR");
  assert.equal(row.dividendSymbol, "NVDA");
  assert.equal(row.dividendRate, 1);
  assert.equal(row.dividendCurrency, "USD");
  assert.equal(row.lastDividendPerShare, 0.25);
  assert.equal(row.lastDividendCurrency, "USD");
  assert.equal(row.dividendPayDate, "2026-12-23");

  const rows = buildUpcomingPortfolioDividends({
    positions: [{ symbol: "NVD.DE", name: "NVIDIA", quantity: 10, currency: "EUR" }],
    payments: [],
    quotes: { "NVD.DE": row },
    fx,
    today,
  });
  assert.equal(rows[0]?.date, "2026-12-23");
  assert.equal(rows[0]?.estimated, false);
  // $0.25 × 10 shares after 10% US withholding, in euros.
  assert.equal(rows[0]?.currency, "EUR");
  assert.ok(Math.abs(rows[0]!.amount - 0.25 * 10 * 0.9 * 0.86) < 0.01);
});
