import assert from "node:assert/strict";
import { test } from "node:test";

import { buildUpcomingPortfolioDividends, withUsListingPayDate } from "./portfolioDividends";
import { usListingForEuYahooSymbol } from "./t212Ticker";

const today = "2026-12-08";
const fx = { USD: 1, EUR: 0.86 } as unknown as Parameters<typeof buildUpcomingPortfolioDividends>[0]["fx"];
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

test("EU lines of US companies take the pay date from the US listing (NVD.DE)", () => {
  assert.equal(usListingForEuYahooSymbol("NVD.DE"), "NVDA");
  assert.equal(usListingForEuYahooSymbol("NVDA"), null);
  assert.equal(usListingForEuYahooSymbol("ASML.AS"), null);
  assert.equal(usListingForEuYahooSymbol("ALV.DE"), null);

  const nvdDe = {
    currency: "EUR",
    price: 150,
    dividendYield: 0.0072,
    dividendRate: 0.92,
    exDividendDate: "2026-12-02",
    dividendPayDate: null,
    lastDividendPerShare: 0.25,
    lastDividendDate: "2026-12-02",
  };
  // Without the US pay date the December payment is skipped: the ex-date has passed.
  const before = buildUpcomingPortfolioDividends({ positions: [pos("NVD.DE")], payments: [], quotes: { "NVD.DE": nvdDe }, fx, today });
  assert.ok(!before.some((r) => r.date.startsWith("2026-12")));

  const filled = withUsListingPayDate(nvdDe, { exDividendDate: "2026-12-02", dividendPayDate: "2026-12-23" }, today);
  assert.equal(filled.dividendPayDate, "2026-12-23");
  const rows = buildUpcomingPortfolioDividends({ positions: [pos("NVD.DE")], payments: [], quotes: { "NVD.DE": filled }, fx, today });
  assert.equal(rows[0]?.date, "2026-12-23");
  assert.equal(rows[0]?.estimated, false);

  // Different dividends on the two listings: nothing is copied.
  assert.equal(withUsListingPayDate(nvdDe, { exDividendDate: "2027-03-04", dividendPayDate: "2027-03-25" }, today).dividendPayDate, null);
  // A pay date already behind us is not copied either.
  assert.equal(withUsListingPayDate(nvdDe, { exDividendDate: "2026-09-04", dividendPayDate: "2026-10-01" }, today).dividendPayDate, null);
});
