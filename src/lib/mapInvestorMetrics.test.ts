import assert from "node:assert/strict";
import { test } from "node:test";

import { pickDividendYield } from "./mapInvestorMetrics";

test("ADR yield uses the listing-currency dividend, not the home-market trailing figure", () => {
  // TSM: trailing rate 28 is Taiwan dollars over a USD price.
  const tsm = { regularMarketPrice: 340.8, dividendRate: 3.77, trailingAnnualDividendRate: 28, trailingAnnualDividendYield: 0.0781 };
  assert.ok(Math.abs(pickDividendYield(tsm, null)! - 3.77 / 340.8) < 1e-9);
  // summaryDetail.dividendYield (decimal) wins when present.
  assert.equal(pickDividendYield(tsm, { dividendYield: 0.0111 }), 0.0111);
});

test("London price in pence: percent field and trailing pence ratio are not mixed up", () => {
  const ulvr = { regularMarketPrice: 5166, currency: "GBp", dividendRate: 1.56, dividendYield: 3.06, trailingAnnualDividendYield: 0.0004 };
  assert.equal(pickDividendYield(ulvr, { dividendYield: 0.0306 }), 0.0306);
  // Without summaryDetail the pound rate is read against the price in pounds.
  assert.ok(Math.abs(pickDividendYield(ulvr, null)! - 1.56 / 51.66) < 1e-9);
});

test("non-payers and impossible yields", () => {
  assert.equal(pickDividendYield({ regularMarketPrice: 100, trailingAnnualDividendYield: 0 }, null), 0);
  assert.equal(pickDividendYield({ regularMarketPrice: 100 }, null), null);
  assert.equal(pickDividendYield({ regularMarketPrice: 1, trailingAnnualDividendYield: 0.9 }, null), null);
});

test("dividend growth from payment history counts the same number of payments per year", async () => {
  const { growthPillsFromDividendEvents } = await import("./portfolioDividends");
  // Quarterly payer raising 5% a year, paying early in Mar/Jun/Sep/Dec; "today" is just after a December payment.
  const dividends: { date: string; amount: number }[] = [];
  for (let y = 2022; y <= 2026; y++) {
    for (const m of ["03", "06", "09", "12"]) dividends.push({ date: `${y}-${m}-08`, amount: 2 * 1.05 ** (y - 2022) });
  }
  const pills = growthPillsFromDividendEvents({ events: { dividends } }, new Date("2026-12-10T00:00:00Z"));
  assert.ok(pills);
  assert.ok(Math.abs(pills.oneYear! - 5) < 0.01, `1Y ${pills.oneYear}`);
  assert.ok(Math.abs(pills.threeYear! - 5) < 0.01, `3Y ${pills.threeYear}`);
  assert.equal(growthPillsFromDividendEvents({ events: {} }, new Date()), null);
});
