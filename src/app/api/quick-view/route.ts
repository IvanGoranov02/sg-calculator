import { mapInvestorMetrics } from "@/lib/mapInvestorMetrics";
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/rateLimit";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import { isValidStockSymbolInput } from "@/lib/stockSymbol";
import { usListingForEuYahooSymbol } from "@/lib/t212Ticker";
import { enrichBundleWithYahooPrices } from "@/lib/yahooStockPriceHistory";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Price, chart history and a few key figures for the quick stock window: the same Yahoo price
 * path as the stock page (same quote mapping, intraday, EUR rate), without the fundamentals.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("symbol") ?? "";
  if (!isValidStockSymbolInput(raw)) return Response.json({ error: "Invalid symbol" }, { status: 400 });
  // EU lines of US companies (NVD.DE) show the US listing, as the stock page does.
  const symbol = usListingForEuYahooSymbol(raw) ?? raw.trim().toUpperCase();

  const limited = checkRateLimit("quick-view", clientKeyFromRequest(request), 40, 60_000);
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

  const bundle: StockAnalysisBundle = {
    quote: { symbol, name: symbol, price: 0, change: 0, changesPercentage: 0 },
    income: [],
    cashFlow: [],
    balanceSheet: [],
    historical: [],
    investor: mapInvestorMetrics({}, null),
    incomeQuarterly: [],
    cashFlowQuarterly: [],
    balanceSheetQuarterly: [],
    dividendQuarterly: [],
  };
  await enrichBundleWithYahooPrices(bundle);
  if (!(bundle.quote.price > 0)) return Response.json({ error: "No price for this symbol" }, { status: 404 });

  const inv = bundle.investor;
  return Response.json(
    {
      quote: bundle.quote,
      eurPerUsd: bundle.eurPerUsd ?? null,
      historical: bundle.historical,
      intraday: bundle.intraday ?? null,
      investor: {
        currency: inv.currency,
        marketCap: inv.marketCap,
        trailingPE: inv.trailingPE,
        forwardPE: inv.forwardPE,
        fiftyTwoWeekLow: inv.fiftyTwoWeekLow,
        fiftyTwoWeekHigh: inv.fiftyTwoWeekHigh,
        dividendYield: inv.dividendYield,
        averageDailyVolume3Month: inv.averageDailyVolume3Month,
        beta: inv.beta,
        trailingEps: inv.trailingEps,
      },
    },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
