import type { Metadata } from "next";

import { SuperInvestorsList, type InvestorCard } from "@/components/superinvestors/SuperInvestorsList";
import { SUPER_INVESTORS } from "@/lib/superinvestors/investors";
import { readLatestAll, readTickers, type TickerInfo } from "@/lib/superinvestors/store";

export const metadata: Metadata = { title: "Superinvestors" };

export const dynamic = "force-dynamic";

export default async function SuperInvestorsPage() {
  const latest = await readLatestAll().catch(() => null);
  const top = (latest ?? []).flatMap((l) => l.holdings.slice(0, 6).map((h) => h.c));
  const tickers: Record<string, TickerInfo> = await readTickers(top).catch(() => ({}));
  const cards: InvestorCard[] = SUPER_INVESTORS.map((inv) => {
    const l = latest?.find((x) => x.slug === inv.slug);
    return {
      slug: inv.slug,
      person: inv.person,
      firm: inv.firm,
      period: l?.period ?? null,
      filedAt: l?.filedAt ?? null,
      total: l?.total ?? null,
      positions: l?.positions ?? null,
      quarters: l?.quarters ?? 0,
      firstPeriod: l?.firstPeriod ?? null,
      changes: l ? l.changes.filter((ch) => ch.kind !== "split").length : 0,
      top: (l?.holdings ?? []).slice(0, 6).map((h) => ({
        c: h.c,
        n: h.n,
        ticker: tickers[h.c]?.ticker ?? null,
        weight: l && l.total > 0 ? h.v / l.total : 0,
        p: h.p,
      })),
    };
  });
  return <SuperInvestorsList cards={cards} unavailable={latest == null} />;
}
