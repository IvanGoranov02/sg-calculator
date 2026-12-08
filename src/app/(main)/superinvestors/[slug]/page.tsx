import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SuperInvestorView, type InvestorViewData } from "@/components/superinvestors/SuperInvestorView";
import { superInvestorBySlug } from "@/lib/superinvestors/investors";
import { readActivity, readHoldingHistory, readPeriod, readPeriodList, readTickers } from "@/lib/superinvestors/store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; tab?: string; stock?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const inv = superInvestorBySlug((await params).slug);
  return { title: inv ? `${inv.person} · Superinvestors` : "Superinvestors" };
}

export default async function SuperInvestorPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const inv = superInvestorBySlug(slug);
  if (!inv) notFound();
  const sp = await searchParams;
  const tab = sp.tab === "activity" ? "activity" : sp.tab === "stock" && sp.stock ? "stock" : "portfolio";

  let data: InvestorViewData;
  try {
    const periods = await readPeriodList(slug);
    const chosen = periods.find((p) => p.period === sp.q)?.period ?? periods[0]?.period ?? null;
    const detail = chosen ? await readPeriod(slug, chosen) : null;
    const activity = tab === "activity" ? await readActivity(slug) : null;
    const stockCusip = tab === "stock" ? String(sp.stock).toUpperCase().slice(0, 9) : null;
    const history = stockCusip ? await readHoldingHistory(slug, stockCusip) : null;
    const cusips = [
      ...(detail?.holdings.map((h) => h.c) ?? []),
      ...(detail?.changes.map((c) => c.c) ?? []),
      ...(activity?.flatMap((a) => a.changes.map((c) => c.c)) ?? []),
      ...(stockCusip ? [stockCusip] : []),
    ];
    const tickers = await readTickers(cusips);
    let stockName: string | null = null;
    if (stockCusip) {
      stockName =
        detail?.holdings.find((h) => h.c === stockCusip)?.n ??
        activity?.flatMap((a) => a.changes).find((c) => c.c === stockCusip)?.n ??
        tickers[stockCusip]?.name ??
        null;
    }
    data = { periods, detail, activity, history, stock: stockCusip ? { c: stockCusip, n: stockName } : null, tickers, unavailable: false };
  } catch {
    data = { periods: [], detail: null, activity: null, history: null, stock: null, tickers: {}, unavailable: true };
  }
  return <SuperInvestorView investor={inv} tab={tab} data={data} />;
}
