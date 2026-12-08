/** Compares the old and new dividend-yield pick on live Yahoo data. node --import tsx scripts/yield-check.ts TSM UNH ... */
import YahooFinance from "yahoo-finance2";

import { pickDividendYield } from "../src/lib/mapInvestorMetrics";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
const symbols = process.argv.slice(2);

async function main() {
  for (const s of symbols) {
    try {
      const q = (await yf.quote(s)) as unknown as Record<string, unknown>;
      const qs = (await yf.quoteSummary(s, { modules: ["summaryDetail"] })) as unknown as Record<string, unknown>;
      const sd = (qs.summaryDetail ?? null) as Record<string, unknown> | null;
      const old = (q.trailingAnnualDividendYield as number | undefined) ?? null;
      const now = pickDividendYield(q, sd);
      const pct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(2)}%`);
      console.log(
        s.padEnd(9),
        `price ${q.regularMarketPrice} ${q.currency}`.padEnd(22),
        `rate ${q.dividendRate ?? "—"} trailingRate ${q.trailingAnnualDividendRate ?? "—"}`.padEnd(40),
        `old ${pct(old)}  new ${pct(now)}`,
      );
    } catch (e) {
      console.log(s, "error", (e as Error).message.slice(0, 80));
    }
  }
}
void main();
