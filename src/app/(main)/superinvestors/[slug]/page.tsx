import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SuperInvestorView, type InvestorViewData } from "@/components/superinvestors/SuperInvestorView";
import { superInvestorBySlug } from "@/lib/superinvestors/investors";
import { estimateCostBasis } from "@/lib/superinvestors/portfolio";
import { livePrices } from "@/lib/superinvestors/prices";
import {
  readActivity,
  readHoldingHistory,
  readPeriod,
  readPeriodList,
  readTickers,
  readValueHistory,
} from "@/lib/superinvestors/store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; tab?: string; stock?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const slug = (await params).slug;
  const inv = superInvestorBySlug(slug);
  return {
    title: inv ? `${inv.person} · Superinvestors` : "Superinvestors",
    alternates: { canonical: inv ? `/superinvestors/${inv.slug}` : "/superinvestors" },
  };
}

/** Quarters of trades sent to the page on the portfolio tab (the rest load with the trades tab). */
const ACTIVITY_PREVIEW = 6;

export default async function SuperInvestorPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const inv = superInvestorBySlug(slug);
  if (!inv) notFound();
  const sp = await searchParams;
  const tab = sp.tab === "activity" ? "activity" : sp.tab === "stock" && sp.stock ? "stock" : "portfolio";

  let data: InvestorViewData;
  try {
    const [periods, activity, values] = await Promise.all([readPeriodList(slug), readActivity(slug), readValueHistory(slug)]);
    const latest = periods[0]?.period ?? null;
    const chosen = periods.find((p) => p.period === sp.q)?.period ?? latest;
    const oldest = periods.at(-1)?.period ?? null;
    const [detail, first] = await Promise.all([
      chosen ? readPeriod(slug, chosen) : null,
      oldest ? readPeriod(slug, oldest) : null,
    ]);
    // Cost and last trade as of the chosen quarter.
    const upTo = activity.filter((a) => !chosen || a.period <= chosen);
    const { basis, last } = estimateCostBasis(first, upTo);
    const stockCusip = tab === "stock" ? String(sp.stock).toUpperCase().slice(0, 9) : null;
    const history = stockCusip ? await readHoldingHistory(slug, stockCusip) : null;
    const shownActivity = tab === "activity" ? activity : activity.slice(0, ACTIVITY_PREVIEW);
    const held = detail?.holdings ?? [];
    const tickers = await readTickers([
      ...held.map((h) => h.c),
      ...shownActivity.flatMap((a) => a.changes.map((c) => c.c)),
      ...(stockCusip ? [stockCusip] : []),
    ]);
    const isLatest = chosen != null && chosen === latest;
    const prices = isLatest ? await livePrices(held.filter((h) => !h.p).flatMap((h) => (tickers[h.c]?.ticker ? [tickers[h.c]!.ticker!] : []))) : {};
    const heldKeys = new Set(held.map((h) => h.c));
    data = {
      periods,
      detail,
      activity: shownActivity,
      activityTotal: activity.length,
      history,
      stock: stockCusip
        ? {
            c: stockCusip,
            n:
              held.find((h) => h.c === stockCusip)?.n ??
              activity.flatMap((a) => a.changes).find((c) => c.c === stockCusip)?.n ??
              tickers[stockCusip]?.name ??
              null,
          }
        : null,
      tickers,
      values: values.map((v) => ({ period: v.period, total: v.total })),
      basis: Object.fromEntries([...basis].filter(([c]) => heldKeys.has(c))),
      last: Object.fromEntries([...last].filter(([c]) => heldKeys.has(c))),
      prices,
      isLatest,
      unavailable: false,
    };
  } catch {
    data = {
      periods: [],
      detail: null,
      activity: [],
      activityTotal: 0,
      history: null,
      stock: null,
      tickers: {},
      values: [],
      basis: {},
      last: {},
      prices: {},
      isLatest: false,
      unavailable: true,
    };
  }
  return <SuperInvestorView investor={inv} tab={tab} data={data} />;
}
