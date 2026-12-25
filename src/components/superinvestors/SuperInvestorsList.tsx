"use client";

import { ArrowDownRight, ArrowUpRight, ChevronRight, Flame, Search, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { useStockQuickView } from "@/components/stock/StockQuickView";
import { day, money, pct, quarterLabel } from "@/components/superinvestors/format";
import { CountUp, InvestorAvatar, rise, SecurityLogo, SignedPct, Sparkline } from "@/components/superinvestors/parts";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import type { InvestorPhoto } from "@/lib/superinvestors/investors";
import type { ChangeKind } from "@/lib/superinvestors/portfolio";
import { cn } from "@/lib/utils";

export type Move = {
  slug: string;
  period: string;
  c: string;
  n: string;
  ticker: string | null;
  kind: ChangeKind;
  /** Shares traded × quarter-end price; negative for sales. */
  value: number;
  /** Change against the shares held before; null for new and sold-out positions. */
  rel: number | null;
  /** The trade as a share of the portfolio. */
  share: number;
};

export type InvestorCard = {
  slug: string;
  person: string;
  firm: string;
  style: { en: string; bg: string };
  photo: InvestorPhoto | null;
  period: string | null;
  filedAt: string | null;
  total: number | null;
  prevTotal: number | null;
  positions: number | null;
  quarters: number;
  firstPeriod: string | null;
  spark: number[];
  top: { c: string; n: string; ticker: string | null; weight: number; p: "PUT" | "CALL" | null }[];
  moves: Move[];
};

export type ListData = {
  cards: InvestorCard[];
  feed: Move[];
  consensus: { c: string; n: string; ticker: string | null; slugs: string[]; value: number; avgWeight: number }[];
  unavailable: boolean;
};

type SortKey = "value" | "change" | "name";

const TEXT = {
  en: {
    title: "Superinvestors",
    intro:
      "Follow the portfolios of the world's best-known investors from the 13F reports their firms file with the SEC each quarter. New reports appear within hours of being filed; every past quarter is kept.",
    combined: "Combined portfolios",
    investors: "Investors",
    positions: "Positions",
    newest: "Newest report",
    search: "Search investors",
    sort: { value: "Largest", change: "Best quarter", name: "A–Z" } as Record<SortKey, string>,
    vsPrev: "QoQ",
    top: "Top holdings",
    latestMoves: "Latest moves",
    history: (n: number, from: string) => `${n} quarters since ${from}`,
    filed: "filed",
    collecting: "Data is being collected; it appears within a few hours.",
    unavailable: "The data could not be loaded right now. Try again in a minute.",
    feedTitle: "Biggest moves in the latest reports",
    feedHint: "Click a trade to see it on the price chart.",
    consensusTitle: "Most owned by superinvestors",
    consensusHint: "Stocks held by several of the investors right now.",
    holders: (n: number) => `${n} investors`,
    avgWeight: "avg. weight",
    kinds: { new: "New", add: "Added", reduce: "Reduced", sold: "Sold out", split: "Split" } as Record<ChangeKind, string>,
    noResults: "No investor matches.",
    open: "Open portfolio",
    note: "13F reports show positions at the end of each quarter and are filed up to 45 days later. Only US-listed stocks, ADRs, options and convertible notes are covered: no cash, foreign shares or short positions. Trade values are estimated at quarter-end prices.",
    photos: "Photos: Wikimedia Commons (licences on each investor's page).",
  },
  bg: {
    title: "Суперинвеститори",
    intro:
      "Следи портфейлите на най-известните инвеститори в света от 13F отчетите, които фирмите им подават в SEC всяко тримесечие. Нов отчет се появява до няколко часа след подаването; всяко минало тримесечие се пази.",
    combined: "Общо в портфейлите",
    investors: "Инвеститори",
    positions: "Позиции",
    newest: "Най-нов отчет",
    search: "Търси инвеститор",
    sort: { value: "Най-големи", change: "Най-добро тримесечие", name: "А–Я" } as Record<SortKey, string>,
    vsPrev: "за тримесечието",
    top: "Най-големи позиции",
    latestMoves: "Последни сделки",
    history: (n: number, from: string) => `${n} тримесечия от ${from}`,
    filed: "подаден",
    collecting: "Данните се събират; ще се появят до няколко часа.",
    unavailable: "Данните не могат да се заредят в момента. Опитай пак след минута.",
    feedTitle: "Най-големите сделки в последните отчети",
    feedHint: "Натисни сделка, за да я видиш върху графиката на цената.",
    consensusTitle: "Най-притежавани от суперинвеститорите",
    consensusHint: "Акции, които няколко от инвеститорите държат в момента.",
    holders: (n: number) => `${n} инвеститори`,
    avgWeight: "среден дял",
    kinds: { new: "Нова", add: "Добавил", reduce: "Намалил", sold: "Продал", split: "Разделяне" } as Record<ChangeKind, string>,
    noResults: "Няма такъв инвеститор.",
    open: "Отвори портфейла",
    note: "13F отчетите показват позициите в края на всяко тримесечие и се подават до 45 дни по-късно. Включени са само акции, ADR, опции и конвертируеми облигации, търгувани в САЩ: без кеш, чуждестранни акции и къси позиции. Стойностите на сделките са оценени по цените в края на тримесечието.",
    photos: "Снимки: Wikimedia Commons (лицензите са на страницата на всеки инвеститор).",
  },
} as const;

type Txt = (typeof TEXT)["en"] | (typeof TEXT)["bg"];

function MoveBadge({ m, c }: { m: Move; c: Txt }) {
  const buy = m.value > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
        buy ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400",
      )}
    >
      {buy ? <ArrowUpRight className="size-3" aria-hidden /> : <ArrowDownRight className="size-3" aria-hidden />}
      {c.kinds[m.kind]}
      {m.rel != null ? ` ${m.rel > 0 ? "+" : "−"}${Math.abs(m.rel * 100).toFixed(0)}%` : ""}
    </span>
  );
}

export function SuperInvestorsList({ data }: { data: ListData }) {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const openQuick = useStockQuickView();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("value");
  const bySlug = useMemo(() => new Map(data.cards.map((x) => [x.slug, x])), [data.cards]);

  const withData = data.cards.filter((x) => x.total != null);
  const combined = withData.reduce((a, x) => a + (x.total ?? 0), 0);
  const positions = withData.reduce((a, x) => a + (x.positions ?? 0), 0);
  const newest = withData.map((x) => x.filedAt ?? "").sort().at(-1) ?? null;

  const growth = (x: InvestorCard) => (x.total != null && x.prevTotal ? x.total / x.prevTotal - 1 : -Infinity);
  const cards = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? data.cards.filter((x) => `${x.person} ${x.firm}`.toLowerCase().includes(q)) : data.cards;
    return [...list].sort((a, b) =>
      sort === "name" ? a.person.localeCompare(b.person) : sort === "change" ? growth(b) - growth(a) : (b.total ?? -1) - (a.total ?? -1),
    );
  }, [data.cards, query, sort]);

  const openTrade = (m: Move) => {
    const who = bySlug.get(m.slug)?.person ?? "";
    if (m.ticker) openQuick?.(m.ticker, { url: `/api/superinvestors/trades?slug=${m.slug}&cusip=${m.c}`, who });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <section className="animate-rise relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card sm:p-7">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(700px 260px at 0% 0%, color-mix(in oklab, var(--primary) 18%, transparent), transparent 70%), radial-gradient(560px 240px at 100% 100%, color-mix(in oklab, var(--chart-3) 12%, transparent), transparent 70%)",
          }}
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0 max-w-2xl">
            <h1 className="flex items-center gap-2.5 text-3xl font-semibold tracking-tight max-[429px]:text-xl max-[339px]:flex-col max-[339px]:items-start">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Users className="size-5" aria-hidden />
              </span>
              {c.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{c.intro}</p>
          </div>
          <div className="flex -space-x-3">
            {data.cards.slice(0, 7).map((x, i) => (
              <span key={x.slug} className="animate-rise" style={rise(i, 60)}>
                <InvestorAvatar person={x.person} photo={x.photo ?? undefined} size={44} />
              </span>
            ))}
          </div>
        </div>
        {withData.length ? (
          <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: c.combined, node: <CountUp value={combined} format={(n) => money(n, bg)} /> },
              { label: c.investors, node: <CountUp value={withData.length} format={(n) => String(Math.round(n))} /> },
              { label: c.positions, node: <CountUp value={positions} format={(n) => String(Math.round(n))} /> },
              { label: c.newest, node: <span>{newest ? day(newest, bg) : "—"}</span> },
            ].map((s, i) => (
              <div key={s.label} className={cn("animate-rise min-w-0 rounded-xl border border-border/70 bg-background/50 p-3.5 backdrop-blur", (i === 0 || i === 3) && "max-sm:col-span-2")} style={rise(i + 2, 70)}>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-2xl font-semibold max-sm:text-xl max-[23.4rem]:text-lg">{s.node}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {data.unavailable ? <p className="text-sm text-amber-400">{c.unavailable}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={c.search}
            aria-label={c.search}
            className="h-9 w-full rounded-lg border border-border bg-card pl-8 pr-3 text-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(Object.keys(c.sort) as SortKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSort(k)}
              aria-pressed={sort === k}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                sort === k ? "border-primary bg-primary/15 text-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted",
              )}
            >
              {c.sort[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((x, i) => (
          <Link
            key={x.slug}
            href={`/superinvestors/${x.slug}`}
            className="animate-rise group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg"
            style={rise(i, 55)}
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              style={{ background: "linear-gradient(180deg, color-mix(in oklab, var(--primary) 10%, transparent), transparent)" }}
              aria-hidden
            />
            <div className="relative flex items-center gap-3">
              <InvestorAvatar person={x.person} photo={x.photo ?? undefined} size={52} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold">{x.person}</p>
                <p className="truncate text-xs text-muted-foreground">{x.firm}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-primary">{x.style[bg ? "bg" : "en"]}</p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
            </div>

            {x.period && x.total != null ? (
              <>
                <div className="relative mt-4 flex items-end justify-between gap-3 max-sm:flex-wrap">
                  <div className="min-w-0">
                    <p className="text-2xl font-semibold tabular-nums max-[429px]:text-xl">{money(x.total, bg)}</p>
                    <p className="text-xs text-muted-foreground">
                      {x.prevTotal ? (
                        <>
                          <SignedPct pct={x.total / x.prevTotal - 1} className="font-semibold" /> {c.vsPrev} ·{" "}
                        </>
                      ) : null}
                      {x.positions} {c.positions.toLowerCase()} · {quarterLabel(x.period)}
                    </p>
                  </div>
                  <div className="w-28 shrink-0">
                    <Sparkline values={x.spark} />
                  </div>
                </div>

                <div className="relative mt-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{c.top}</p>
                  <ul className="mt-2 space-y-1.5">
                    {x.top.map((h, j) => (
                      <li key={`${h.c}${h.p ?? ""}`} className="flex items-center gap-2 text-xs">
                        <SecurityLogo ticker={h.ticker} name={h.n} size="xs" />
                        <span className="w-12 shrink-0 truncate font-semibold">{h.ticker ?? h.c.slice(0, 6)}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {h.n}
                          {h.p ? ` (${h.p})` : ""}
                        </span>
                        <span className="relative h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-muted">
                          <span
                            className="animate-bar-grow absolute inset-y-0 left-0 rounded-full bg-primary"
                            style={{ width: `${Math.min(100, h.weight * 100)}%`, ...rise(i + j, 40) }}
                          />
                        </span>
                        <span className="w-11 shrink-0 text-right tabular-nums">{pct(h.weight)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {x.moves.length ? (
                  <div className="relative mt-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{c.latestMoves}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {x.moves.map((m) => (
                        <span key={m.c} className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/40 py-1 pl-1 pr-2 text-xs">
                          <SecurityLogo ticker={m.ticker} name={m.n} size="xs" />
                          <span className="font-semibold">{m.ticker ?? m.n.slice(0, 8)}</span>
                          <MoveBadge m={m} c={c} />
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                <p className="relative mt-auto pt-4 text-[11px] text-muted-foreground">
                  {x.filedAt ? `${c.filed} ${day(x.filedAt, bg)}` : ""}
                  {x.firstPeriod ? ` · ${c.history(x.quarters, x.firstPeriod.slice(0, 4))}` : ""}
                </p>
              </>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">{c.collecting}</p>
            )}
          </Link>
        ))}
      </div>
      {cards.length === 0 ? <p className="text-sm text-muted-foreground">{c.noResults}</p> : null}

      {data.feed.length || data.consensus.length ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          {data.feed.length ? (
            <section className="animate-rise rounded-2xl border border-border bg-card shadow-card lg:col-span-3">
              <header className="border-b border-border px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Flame className="size-4 text-orange-400" aria-hidden />
                  {c.feedTitle}
                </h2>
                <p className="text-xs text-muted-foreground">{c.feedHint}</p>
              </header>
              <ul className="divide-y divide-border/60">
                {data.feed.map((m, i) => {
                  const who = bySlug.get(m.slug);
                  return (
                    <li key={`${m.slug}|${m.c}`} className="animate-rise" style={rise(i, 35)}>
                      <button
                        type="button"
                        onClick={() => openTrade(m)}
                        disabled={!m.ticker}
                        className="grid w-full grid-cols-[auto_auto_1fr_auto] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40 disabled:cursor-default"
                      >
                        {who ? <InvestorAvatar person={who.person} photo={who.photo ?? undefined} size={30} /> : <span />}
                        <SecurityLogo ticker={m.ticker} name={m.n} />
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">{m.ticker ?? m.c}</span>
                            <MoveBadge m={m} c={c} />
                          </span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {who?.person} · {quarterLabel(m.period)}
                          </span>
                        </span>
                        <span className={cn("text-right text-sm font-semibold tabular-nums", m.value > 0 ? "text-emerald-400" : "text-red-400")}>
                          {m.value > 0 ? "+" : "−"}
                          {money(Math.abs(m.value), bg)}
                          <span className="block text-[11px] font-normal text-muted-foreground">{pct(m.share, 1)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {data.consensus.length ? (
            <section className="animate-rise rounded-2xl border border-border bg-card shadow-card lg:col-span-2" style={rise(2, 80)}>
              <header className="border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold">{c.consensusTitle}</h2>
                <p className="text-xs text-muted-foreground">{c.consensusHint}</p>
              </header>
              <ul className="divide-y divide-border/60">
                {data.consensus.map((o, i) => (
                  <li key={o.c} className="animate-rise" style={rise(i, 35)}>
                    <button
                      type="button"
                      onClick={() => (o.ticker ? openQuick?.(o.ticker) : undefined)}
                      disabled={!o.ticker}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40 disabled:cursor-default"
                    >
                      <span className="w-4 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                      <SecurityLogo ticker={o.ticker} name={o.n} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{o.ticker ?? o.c}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {c.holders(o.slugs.length)} · {c.avgWeight} {pct(o.avgWeight)}
                        </span>
                      </span>
                      <span className="flex -space-x-2">
                        {o.slugs.slice(0, 4).map((s) => {
                          const w = bySlug.get(s);
                          return w ? <InvestorAvatar key={s} person={w.person} photo={w.photo ?? undefined} size={24} /> : null;
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      <footer className="space-y-1 text-xs text-muted-foreground">
        <p className="max-w-3xl">{c.note}</p>
        <p>{c.photos}</p>
      </footer>
    </div>
  );
}
