import type { Metadata } from "next";

import { SuperInvestorsList, type InvestorCard, type ListData, type Move } from "@/components/superinvestors/SuperInvestorsList";
import { FOLLOWED_SLUGS, SUPER_INVESTORS } from "@/lib/superinvestors/investors";
import { tradedShares, tradedValue, type Change } from "@/lib/superinvestors/portfolio";
import { readLatestAll, readTickers, readValueHistory, type LatestRow, type TickerInfo, type ValuePoint } from "@/lib/superinvestors/store";

export const metadata: Metadata = { title: "Superinvestors", alternates: { canonical: "/superinvestors" } };

export const dynamic = "force-dynamic";

/** Quarters shown in each card's trend line. */
const SPARK_QUARTERS = 40;

function moveOf(slug: string, period: string, total: number, ch: Change): Omit<Move, "ticker"> {
  const before = ch.ps * (ch.split ?? 1);
  return {
    slug,
    period,
    c: ch.c,
    n: ch.n,
    kind: ch.kind,
    value: tradedValue(ch),
    rel: before > 0 && ch.s > 0 ? tradedShares(ch) / before : null,
    share: total > 0 ? Math.abs(tradedValue(ch)) / total : 0,
  };
}

export default async function SuperInvestorsPage() {
  const [latest, values] = await Promise.all([
    readLatestAll().catch(() => null as LatestRow[] | null),
    readValueHistory().catch(() => [] as ValuePoint[]),
  ]);
  // Only investors still followed (quarters of removed ones are dropped on the next collection run).
  const rows = (latest ?? []).filter((l) => FOLLOWED_SLUGS.has(l.slug));

  // Biggest trades of each investor's newest quarter (splits are not trades; options are left out).
  const moves = rows.flatMap((l) =>
    l.changes
      .filter((ch) => ch.kind !== "split" && !ch.p && Math.abs(tradedShares(ch)) >= 1)
      .map((ch) => moveOf(l.slug, l.period, l.total, ch)),
  );
  moves.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));

  // Stocks held by the most investors right now.
  const owners = new Map<string, { c: string; n: string; slugs: Set<string>; value: number; weightSum: number }>();
  for (const l of rows) {
    for (const h of l.holdings) {
      if (h.p || h.t !== "SH") continue;
      const o = owners.get(h.c) ?? { c: h.c, n: h.n, slugs: new Set<string>(), value: 0, weightSum: 0 };
      o.slugs.add(l.slug);
      o.value += h.v;
      o.weightSum += l.total > 0 ? h.v / l.total : 0;
      owners.set(h.c, o);
    }
  }
  const consensus = [...owners.values()]
    .filter((o) => o.slugs.size >= 2)
    .sort((a, b) => b.slugs.size - a.slugs.size || b.value - a.value)
    .slice(0, 10);

  const feed = moves.slice(0, 14);
  const cusips = new Set<string>([
    ...rows.flatMap((l) => l.holdings.slice(0, 6).map((h) => h.c)),
    ...feed.map((m) => m.c),
    ...consensus.map((o) => o.c),
    ...rows.flatMap((l) => moves.filter((m) => m.slug === l.slug).slice(0, 3).map((m) => m.c)),
  ]);
  const tickers: Record<string, TickerInfo> = await readTickers([...cusips]).catch(() => ({}));
  const tickerOf = (c: string) => tickers[c]?.ticker ?? null;

  const cards: InvestorCard[] = SUPER_INVESTORS.map((inv) => {
    const l = rows.find((x) => x.slug === inv.slug);
    const own = values.filter((v) => v.slug === inv.slug);
    const prev = l ? own.filter((v) => v.period < l.period).at(-1) : undefined;
    return {
      slug: inv.slug,
      person: inv.person,
      firm: inv.firm,
      style: inv.style,
      photo: inv.photo ?? null,
      period: l?.period ?? null,
      filedAt: l?.filedAt ?? null,
      total: l?.total ?? null,
      prevTotal: prev?.total ?? null,
      positions: l?.positions ?? null,
      quarters: l?.quarters ?? 0,
      firstPeriod: l?.firstPeriod ?? null,
      spark: own.slice(-SPARK_QUARTERS).map((v) => Number(v.total)),
      top: (l?.holdings ?? []).slice(0, 5).map((h) => ({
        c: h.c,
        n: h.n,
        ticker: tickerOf(h.c),
        weight: l && l.total > 0 ? h.v / l.total : 0,
        p: h.p,
      })),
      moves: moves
        .filter((m) => m.slug === inv.slug)
        .slice(0, 3)
        .map((m) => ({ ...m, ticker: tickerOf(m.c) })),
    };
  });

  const data: ListData = {
    cards,
    feed: feed.map((m) => ({ ...m, ticker: tickerOf(m.c) })),
    consensus: consensus.map((o) => ({
      c: o.c,
      n: o.n,
      ticker: tickerOf(o.c),
      slugs: [...o.slugs],
      value: o.value,
      avgWeight: o.weightSum / o.slugs.size,
    })),
    unavailable: latest == null,
  };
  return <SuperInvestorsList data={data} />;
}
