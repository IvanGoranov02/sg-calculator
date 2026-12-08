import { quoteCurrencyMajor } from "@/lib/portfolioFx";
import { checkRateLimit, clientKeyFromRequest, rateLimitResponse } from "@/lib/rateLimit";
import { isValidStockSymbolInput } from "@/lib/stockSymbol";
import { usListingForEuYahooSymbol } from "@/lib/t212Ticker";
import { loadFullHistory } from "@/lib/verified/service";
import { yahooFinance } from "@/lib/yahooFinanceClient";
import { reconcileFundamentalsCurrency } from "@/lib/yahooStockPriceHistory";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Every stored year and quarter of a company, for the "all years" view of the charts. The
 * page itself carries the last five years; this is asked only when a visitor wants more.
 * Statements are converted exactly as the page converts them: from the reporting currency
 * Yahoo names for the listing to its quote currency, at today's rate for every period, so
 * old and recent years are in the same units and growth is not distorted by exchange rates.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("ticker") ?? "";
  if (!isValidStockSymbolInput(raw)) return Response.json({ error: "Invalid symbol" }, { status: 400 });
  const asked = raw.trim().toUpperCase();
  const symbol = usListingForEuYahooSymbol(asked) ?? asked;

  const limited = checkRateLimit("stock-history", clientKeyFromRequest(request), 30, 60_000);
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

  try {
    const [history, quote] = await Promise.all([
      loadFullHistory(symbol),
      yahooFinance.quote(symbol).catch(() => null),
    ]);
    if (!history) return Response.json({ available: false });
    const q = (Array.isArray(quote) ? quote[0] : quote) as { currency?: string; financialCurrency?: string } | null;
    const { bundle } = history;
    // Same tags the page's price step sets, so the same conversion runs.
    const fin = quoteCurrencyMajor(q?.financialCurrency || history.currency);
    const listing = quoteCurrencyMajor(q?.currency);
    (bundle as { __financialCurrency?: string }).__financialCurrency = fin.code || history.currency;
    bundle.investor = { ...bundle.investor, currency: listing.code || fin.code || history.currency };
    // Dividends stay the page's own (they come with prices and their own currency rules).
    bundle.dividendQuarterly = [];
    await reconcileFundamentalsCurrency(bundle);
    return Response.json(
      {
        available: true,
        currency: bundle.investor.currency,
        income: bundle.income,
        cashFlow: bundle.cashFlow,
        balanceSheet: bundle.balanceSheet,
        incomeQuarterly: bundle.incomeQuarterly,
        cashFlowQuarterly: bundle.cashFlowQuarterly,
        balanceSheetQuarterly: bundle.balanceSheetQuarterly,
      },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
    );
  } catch {
    return Response.json({ error: "History unavailable" }, { status: 503 });
  }
}
