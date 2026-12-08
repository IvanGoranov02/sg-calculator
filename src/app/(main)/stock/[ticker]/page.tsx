import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { StockAnalysisPageClient } from "@/components/stock/StockAnalysisPageClient";
import { usListingForEuYahooSymbol } from "@/lib/t212Ticker";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ ticker: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { ticker } = await params;
  let sym = ticker ?? "";
  try {
    sym = decodeURIComponent(sym);
  } catch {
    /* keep raw */
  }
  const symbol = sym.trim().toUpperCase();
  return {
    title: symbol || "Stock Analysis",
    alternates: { canonical: symbol ? `/stock/${encodeURIComponent(symbol)}` : "/stock" },
  };
}

export default async function StockTickerPage({ params }: PageProps) {
  const { ticker: raw } = await params;
  let ticker = (raw ?? "").trim();
  try {
    ticker = decodeURIComponent(ticker).trim();
  } catch {
    /* keep raw */
  }

  if (!ticker) redirect("/stock");
  // An EU line of a US company (NVD.DE) is the same company: one page, the US listing's.
  const us = usListingForEuYahooSymbol(ticker);
  if (us) redirect(`/stock/${encodeURIComponent(us)}`);

  return <StockAnalysisPageClient ticker={ticker} />;
}
