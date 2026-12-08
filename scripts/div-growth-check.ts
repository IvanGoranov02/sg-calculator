/** Dividend growth from Yahoo payment history for a few symbols. node --import tsx scripts/div-growth-check.ts TSM KO */
import { fetchDividendGrowthFromHistory } from "../src/lib/portfolioMarketData";

void fetchDividendGrowthFromHistory(process.argv.slice(2)).then((r) => {
  for (const [s, p] of Object.entries(r)) {
    const f = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(2)}%`);
    console.log(s.padEnd(9), p ? `1Y ${f(p.oneYear)}  2Y ${f(p.twoYear)}  3Y ${f(p.threeYear)}` : "none");
  }
});
