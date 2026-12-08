/** How many quarterly periods Yahoo returns for a symbol. node --import tsx scripts/quarters-depth.ts TSM */
import YahooFinance from "yahoo-finance2";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

async function main() {
  for (const s of process.argv.slice(2)) {
    for (const module of ["financials", "balance-sheet", "cash-flow"] as const) {
      try {
        const rows = (await yf.fundamentalsTimeSeries(s, { period1: "2015-01-01", type: "quarterly", module }, { validateResult: false })) as { date: Date | number; totalRevenue?: number; netIncome?: number; dilutedEPS?: number; totalAssets?: number; freeCashFlow?: number }[];
        const dates = rows.map((r) => new Date(r.date).toISOString().slice(0, 10));
        const withData = rows.filter((r) => r.totalRevenue != null || r.netIncome != null || r.totalAssets != null || r.freeCashFlow != null).length;
        console.log(s.padEnd(8), module.padEnd(13), `${rows.length} rows, ${withData} with data`, dates[0], "→", dates[dates.length - 1]);
      } catch (e) {
        console.log(s, module, "error", (e as Error).message.slice(0, 100));
      }
    }
  }
}
void main();
