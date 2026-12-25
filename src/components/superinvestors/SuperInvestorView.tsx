"use client";

import { ArrowDownRight, ArrowLeft, ArrowUpRight, ExternalLink, History, LineChart, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { useStockQuickView } from "@/components/stock/StockQuickView";
import { count, day, filingUrl, money, pct, price, quarterLabel } from "@/components/superinvestors/format";
import { CountUp, InvestorAvatar, rise, SecurityLogo, SignedPct } from "@/components/superinvestors/parts";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import type { SuperInvestor } from "@/lib/superinvestors/investors";
import { tradedShares, tradedValue, type Change, type CostBasis, type LastTrade } from "@/lib/superinvestors/portfolio";
import type { ActivityRow, HoldingPoint, PeriodDetail, PeriodSummary, TickerInfo } from "@/lib/superinvestors/store";
import { cn } from "@/lib/utils";

export type InvestorViewData = {
  periods: PeriodSummary[];
  detail: PeriodDetail | null;
  activity: ActivityRow[];
  activityTotal: number;
  history: HoldingPoint[] | null;
  stock: { c: string; n: string | null } | null;
  tickers: Record<string, TickerInfo>;
  values: { period: string; total: number }[];
  basis: Record<string, CostBasis>;
  last: Record<string, LastTrade>;
  prices: Record<string, number>;
  isLatest: boolean;
  unavailable: boolean;
};

type Tab = "portfolio" | "activity" | "stock";
type SortKey = "weight" | "gain" | "change" | "name";

const TEXT = {
  en: {
    back: "Superinvestors",
    tabs: { portfolio: "Portfolio", activity: "Trades", stock: "Position history" },
    value: "Portfolio value",
    positions: "Positions",
    top10: "Top 10 share",
    filed: "Latest report",
    vsPrev: "vs previous quarter",
    newSold: (n: number, s: number) => `${n} new · ${s} sold out`,
    amended: "amended",
    choose: "Quarter",
    valueOverTime: "Portfolio value over time",
    allocation: "Allocation",
    others: "Others",
    search: "Search holdings",
    sort: { weight: "Largest", gain: "Gain vs investor", change: "Biggest move", name: "A–Z" } as Record<SortKey, string>,
    company: "Company",
    weight: "Weight",
    marketValue: "Value",
    shares: "Shares",
    avgCost: "Investor's avg. price",
    avgCostHint:
      "Estimated: each purchase is valued at the price at the end of its quarter (13F reports give no purchase prices). Positions held before the first stored report start at that quarter's price.",
    priceNow: "Price now",
    gain: "Investor's gain",
    belowCost: "Below investor's price",
    belowCostHint: "The stock trades below the price the investor paid on average: it can be bought cheaper than they did.",
    thisQuarter: "This quarter",
    lastTrade: "Last trade",
    since: "since",
    priceChart: "Price chart with this investor's trades",
    historyOf: "Position history",
    kinds: { new: "New", add: "Added", reduce: "Reduced", sold: "Sold out", split: "Split" } as Record<Change["kind"], string>,
    splitHint: "The stock was split between the two quarters; only shares beyond the split count as traded.",
    buys: (n: number) => `${n} buys`,
    sells: (n: number) => `${n} sells`,
    net: "Net",
    showMore: "Show older quarters",
    firstReport: "First stored report",
    noChanges: "No changes this quarter.",
    sharesChange: "Shares",
    tradeValue: "≈ Value",
    portfolioImpact: "% of portfolio",
    held: "Shares held",
    notHeld: "not held",
    noData: "Data for this investor is being collected; it appears within a few hours.",
    unavailable: "The data could not be loaded right now. Try again in a minute.",
    noResults: "No holdings match.",
    note: "Source: 13F reports filed with the SEC. They show positions at each quarter's end and are filed up to 45 days later; trades are the difference between two quarters, valued at quarter-end prices. Only US-listed stocks, ADRs, options and convertible notes are covered.",
    photo: "Photo",
  },
  bg: {
    back: "Суперинвеститори",
    tabs: { portfolio: "Портфейл", activity: "Сделки", stock: "История на позиция" },
    value: "Стойност на портфейла",
    positions: "Позиции",
    top10: "Дял на топ 10",
    filed: "Последен отчет",
    vsPrev: "спрямо предишното тримесечие",
    newSold: (n: number, s: number) => `${n} нови · ${s} продадени`,
    amended: "поправен",
    choose: "Тримесечие",
    valueOverTime: "Стойност на портфейла във времето",
    allocation: "Разпределение",
    others: "Други",
    search: "Търси в позициите",
    sort: { weight: "Най-големи", gain: "Печалба на инвеститора", change: "Най-голяма промяна", name: "А–Я" } as Record<SortKey, string>,
    company: "Компания",
    weight: "Дял",
    marketValue: "Стойност",
    shares: "Акции",
    avgCost: "Средна цена на инвеститора",
    avgCostHint:
      "Приблизителна: всяка покупка е оценена по цената в края на тримесечието ѝ (13F отчетите не дават цени на покупка). Позиции отпреди първия записан отчет започват от цената на това тримесечие.",
    priceNow: "Цена сега",
    gain: "Печалба на инвеститора",
    belowCost: "Под цената на инвеститора",
    belowCostHint: "Акцията се търгува под средната цена, на която я е купил инвеститорът: може да се купи по-евтино от него.",
    thisQuarter: "Това тримесечие",
    lastTrade: "Последна сделка",
    since: "от",
    priceChart: "Графика на цената със сделките на инвеститора",
    historyOf: "История на позицията",
    kinds: { new: "Нова", add: "Добавил", reduce: "Намалил", sold: "Продал", split: "Разделяне" } as Record<Change["kind"], string>,
    splitHint: "Акциите са разделени между двете тримесечия; за сделка се броят само акциите над разделянето.",
    buys: (n: number) => `${n} покупки`,
    sells: (n: number) => `${n} продажби`,
    net: "Нето",
    showMore: "Покажи по-стари тримесечия",
    firstReport: "Първи записан отчет",
    noChanges: "Няма промени това тримесечие.",
    sharesChange: "Акции",
    tradeValue: "≈ Стойност",
    portfolioImpact: "% от портфейла",
    held: "Държани акции",
    notHeld: "не държи",
    noData: "Данните за този инвеститор се събират; ще се появят до няколко часа.",
    unavailable: "Данните не могат да се заредят в момента. Опитай пак след минута.",
    noResults: "Няма позиции, които да отговарят.",
    note: "Източник: 13F отчетите към SEC. Показват позициите в края на всяко тримесечие и се подават до 45 дни по-късно; сделките са разликата между две тримесечия, оценена по цените в края на тримесечието. Включени са само акции, ADR, опции и конвертируеми облигации, търгувани в САЩ.",
    photo: "Снимка",
  },
} as const;

type Txt = (typeof TEXT)["en"] | (typeof TEXT)["bg"];

const PALETTE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--series-fuchsia)", "var(--series-orange)", "var(--series-teal)", "var(--series-slate)"];

function splitLabel(k: number): string {
  return k >= 1 ? `${Math.round(k)}:1` : `1:${Math.round(1 / k)}`;
}

function relChange(ch: Change): number | null {
  const before = ch.ps * (ch.split ?? 1);
  return before > 0 && ch.s > 0 ? tradedShares(ch) / before : null;
}

function ChangeBadge({ ch, c, compact = false }: { ch: Change | undefined; c: Txt; compact?: boolean }) {
  if (!ch) return <span className="text-xs text-muted-foreground">—</span>;
  const rel = relChange(ch);
  const traded = tradedShares(ch);
  const tone = ch.kind === "split" && Math.abs(traded) < 1 ? "neutral" : ch.kind === "new" || traded > 0 ? "buy" : "sell";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold",
        tone === "buy"
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          : tone === "sell"
            ? "border-red-500/30 bg-red-500/10 text-red-400"
            : "border-border bg-muted text-muted-foreground",
      )}
      title={ch.split ? c.splitHint : undefined}
    >
      {tone === "buy" ? <ArrowUpRight className="size-3" aria-hidden /> : tone === "sell" ? <ArrowDownRight className="size-3" aria-hidden /> : null}
      {c.kinds[ch.kind]}
      {rel != null && ch.kind !== "split" ? ` ${rel > 0 ? "+" : "−"}${(Math.abs(rel) * 100).toFixed(Math.abs(rel) < 0.1 ? 1 : 0)}%` : ""}
      {ch.split && !compact ? ` · ${splitLabel(ch.split)}` : ""}
    </span>
  );
}

export function SuperInvestorView({ investor, tab, data }: { investor: SuperInvestor; tab: Tab; data: InvestorViewData }) {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const router = useRouter();
  const openQuick = useStockQuickView();
  const d = data.detail;
  const base = `/superinvestors/${investor.slug}`;
  const q = d ? `q=${d.period}` : "";
  const href = (t: Tab, extra = "") => `${base}?${[q, t === "portfolio" ? "" : `tab=${t}`, extra].filter(Boolean).join("&")}`;
  const tickerOf = (cusip: string) => data.tickers[cusip]?.ticker ?? null;

  const openChart = (cusip: string) => {
    const t = tickerOf(cusip);
    if (!t) return;
    openQuick?.(t, { url: `/api/superinvestors/trades?slug=${investor.slug}&cusip=${cusip}`, who: investor.person });
  };

  const prevTotal = d?.previous ? (data.values.find((v) => v.period === d.previous)?.total ?? null) : null;
  const top10 = d && d.total > 0 ? d.holdings.slice(0, 10).reduce((a, h) => a + h.v, 0) / d.total : 0;
  const changeByKey = useMemo(() => new Map((d?.changes ?? []).map((ch) => [`${ch.c}|${ch.p ?? ""}`, ch])), [d]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Link href="/superinvestors" className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {c.back}
      </Link>

      <section className="animate-rise relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(600px 240px at 0% 0%, color-mix(in oklab, var(--primary) 16%, transparent), transparent 70%), radial-gradient(520px 220px at 100% 0%, color-mix(in oklab, var(--chart-3) 12%, transparent), transparent 70%)",
          }}
          aria-hidden
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <InvestorAvatar person={investor.person} photo={investor.photo} size={84} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{investor.person}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">{investor.firm}</p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              <Sparkles className="size-3" aria-hidden />
              {investor.style[bg ? "bg" : "en"]}
            </span>
          </div>
          {data.periods.length ? (
            <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground max-sm:w-full max-sm:flex-wrap">
              {c.choose}
              <select
                value={d?.period ?? ""}
                onChange={(e) =>
                  router.push(
                    `${base}?${[`q=${e.target.value}`, tab === "portfolio" ? "" : `tab=${tab}`, tab === "stock" && data.stock ? `stock=${data.stock.c}` : ""]
                      .filter(Boolean)
                      .join("&")}`,
                    { scroll: false },
                  )
                }
                className="h-9 min-w-0 max-w-full rounded-lg border border-border bg-background/60 max-lg:min-h-[44px] px-2 text-sm text-foreground backdrop-blur"
              >
                {data.periods.map((p) => (
                  <option key={p.period} value={p.period}>
                    {quarterLabel(p.period)} · {money(p.total, bg)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {d ? (
          <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={c.value} n={0}>
              <p className="text-2xl font-semibold max-sm:text-xl max-[23.4rem]:text-lg">
                <CountUp value={d.total} format={(n) => money(n, bg)} />
              </p>
              {prevTotal ? (
                <p className="text-xs text-muted-foreground">
                  <SignedPct pct={d.total / prevTotal - 1} className="font-semibold" /> {c.vsPrev}
                </p>
              ) : null}
            </Stat>
            <Stat label={c.positions} n={1}>
              <p className="text-2xl font-semibold max-sm:text-xl max-[23.4rem]:text-lg">
                <CountUp value={d.positions} format={(n) => String(Math.round(n))} />
              </p>
              <p className="text-xs text-muted-foreground">
                {c.newSold(d.changes.filter((x) => x.kind === "new").length, d.changes.filter((x) => x.kind === "sold").length)}
              </p>
            </Stat>
            <Stat label={c.top10} n={2}>
              <p className="text-2xl font-semibold max-sm:text-xl max-[23.4rem]:text-lg">
                <CountUp value={top10} format={(n) => pct(n)} />
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="animate-bar-grow h-full rounded-full bg-primary" style={{ width: `${top10 * 100}%` }} />
              </div>
            </Stat>
            <Stat label={c.filed} n={3}>
              <p className="text-2xl font-semibold max-sm:text-xl max-[23.4rem]:text-lg">{quarterLabel(d.period)}</p>
              <p className="text-xs text-muted-foreground">
                {d.filedAt ? day(d.filedAt, bg) : ""}
                {d.amendedAt ? ` · ${c.amended} ${day(d.amendedAt, bg)}` : ""}
                {d.accessions[0] ? (
                  <>
                    {" · "}
                    <a href={filingUrl(d.cik, d.accessions[0])} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:text-primary">
                      SEC
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  </>
                ) : null}
              </p>
            </Stat>
          </div>
        ) : null}
      </section>

      {data.unavailable ? <p className="text-sm text-amber-400">{c.unavailable}</p> : null}
      {!data.unavailable && !d ? <p className="text-sm text-muted-foreground">{c.noData}</p> : null}

      {d ? (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <ValueChart
              values={data.values}
              current={d.period}
              c={c}
              bg={bg}
              onPick={(p) => router.push(`${base}?q=${p}${tab === "portfolio" ? "" : `&tab=${tab}`}`, { scroll: false })}
            />
            <Allocation detail={d} tickers={data.tickers} c={c} bg={bg} />
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1 shadow-card" role="tablist">
            {(["portfolio", "activity", ...(tab === "stock" ? (["stock"] as const) : [])] as Tab[]).map((t) => (
              <Link
                key={t}
                href={t === "stock" && data.stock ? href("stock", `stock=${data.stock.c}`) : href(t)}
                role="tab"
                aria-selected={tab === t}
                scroll={false}
                className={cn(
                  "rounded-lg px-4 py-2 text-sm font-medium transition-all",
                  tab === t ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {c.tabs[t]}
              </Link>
            ))}
          </div>

          {tab === "portfolio" ? (
            <Holdings data={data} detail={d} c={c} bg={bg} changeByKey={changeByKey} openChart={openChart} historyHref={(cusip) => href("stock", `stock=${cusip}`)} />
          ) : null}

          {tab === "activity" ? <Activity data={data} c={c} bg={bg} openChart={openChart} /> : null}

          {tab === "stock" && data.history && data.stock ? (
            <StockHistory history={data.history} stock={data.stock} ticker={tickerOf(data.stock.c)} c={c} bg={bg} openChart={() => openChart(data.stock!.c)} />
          ) : null}
        </>
      ) : null}

      <footer className="space-y-1 text-xs text-muted-foreground">
        <p className="max-w-3xl">{c.note}</p>
        {investor.photo ? (
          <p>
            {c.photo}:{" "}
            <a href={investor.photo.source} target="_blank" rel="noreferrer" className="hover:text-foreground">
              {investor.photo.author}
            </a>
            , {investor.photo.license}, Wikimedia Commons
          </p>
        ) : null}
      </footer>
    </div>
  );
}

function Stat({ label, n, children }: { label: string; n: number; children: React.ReactNode }) {
  return (
    <div className={cn("animate-rise min-w-0 rounded-xl border border-border/70 bg-background/50 p-3.5 backdrop-blur", (n === 0 || n === 3) && "max-sm:col-span-2")} style={rise(n + 2, 70)}>
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function ValueChart({
  values,
  current,
  c,
  bg,
  onPick,
}: {
  values: { period: string; total: number }[];
  current: string;
  c: Txt;
  bg: boolean;
  onPick: (period: string) => void;
}) {
  const rows = values.map((v) => ({ ...v, label: quarterLabel(v.period) }));
  return (
    <section className="animate-rise rounded-2xl border border-border bg-card p-4 shadow-card lg:col-span-3" style={rise(4, 70)}>
      <h2 className="text-sm font-semibold">{c.valueOverTime}</h2>
      <div className="mt-3 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={rows}
            margin={{ top: 6, right: 4, bottom: 0, left: 0 }}
            onClick={(s) => {
              const label = (s as { activeLabel?: string | number } | null)?.activeLabel;
              const hit = rows.find((r) => r.label === label);
              if (hit) onPick(hit.period);
            }}
          >
            <defs>
              <linearGradient id="si-value" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={28} />
            <YAxis orientation="right" width={64} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => money(v, bg)} />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                if (!r) return null;
                return (
                  <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg">
                    <p className="text-muted-foreground">{r.label}</p>
                    <p className="font-semibold tabular-nums">{money(r.total, bg)}</p>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="total"
              stroke="var(--primary)"
              strokeWidth={2}
              fill="url(#si-value)"
              animationDuration={1100}
              dot={(p: { cx?: number; cy?: number; index?: number; payload?: { period: string } }) =>
                p.payload?.period === current && p.cx != null && p.cy != null ? (
                  <circle key={`dot-${p.index}`} cx={p.cx} cy={p.cy} r={5} fill="var(--primary)" stroke="var(--card)" strokeWidth={2} />
                ) : (
                  <g key={`dot-${p.index}`} />
                )
              }
              activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2, style: { cursor: "pointer" } }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function Allocation({ detail, tickers, c, bg }: { detail: PeriodDetail; tickers: Record<string, TickerInfo>; c: Txt; bg: boolean }) {
  const top = detail.holdings.slice(0, 8);
  const rest = detail.total - top.reduce((a, h) => a + h.v, 0);
  const slices = [
    ...top.map((h) => ({ key: `${h.c}|${h.p ?? ""}|${h.t}`, label: tickers[h.c]?.ticker ?? h.n, v: h.v })),
    ...(rest > detail.total * 0.001 ? [{ key: "others", label: c.others, v: rest }] : []),
  ];
  return (
    <section className="animate-rise rounded-2xl border border-border bg-card p-4 shadow-card lg:col-span-2" style={rise(5, 70)}>
      <h2 className="text-sm font-semibold">{c.allocation}</h2>
      <div className="mt-2 flex items-center gap-4 max-sm:flex-wrap max-sm:justify-center">
        <div className="relative size-40 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={slices} dataKey="v" nameKey="label" innerRadius="62%" outerRadius="100%" paddingAngle={1.5} stroke="none" animationDuration={900}>
                {slices.map((s, i) => (
                  <Cell key={s.key} fill={PALETTE[i % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  const s = active ? (payload?.[0]?.payload as (typeof slices)[number] | undefined) : undefined;
                  if (!s) return null;
                  return (
                    <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg">
                      <p className="font-semibold">{s.label}</p>
                      <p className="tabular-nums text-muted-foreground">
                        {pct(s.v / detail.total)} · {money(s.v, bg)}
                      </p>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-semibold tabular-nums">{detail.positions}</span>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{c.positions}</span>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-1.5 max-sm:basis-40">
          {slices.map((s, i) => (
            <li key={s.key} className="flex items-center gap-2 text-xs">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
              <span className="min-w-0 flex-1 truncate font-medium">{s.label}</span>
              <span className="tabular-nums text-muted-foreground">{pct(s.v / detail.total)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Holdings({
  data,
  detail,
  c,
  bg,
  changeByKey,
  openChart,
  historyHref,
}: {
  data: InvestorViewData;
  detail: PeriodDetail;
  c: Txt;
  bg: boolean;
  changeByKey: Map<string, Change>;
  openChart: (cusip: string) => void;
  historyHref: (cusip: string) => string;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("weight");
  const rows = useMemo(() => {
    const qq = query.trim().toLowerCase();
    const list = detail.holdings.map((h) => {
      const ticker = data.tickers[h.c]?.ticker ?? null;
      const basis = !h.p && h.t === "SH" ? data.basis[h.c] : undefined;
      const now = ticker && data.isLatest && !h.p ? data.prices[ticker] : undefined;
      const gain = basis && now ? now / basis.avgCost - 1 : null;
      return { h, ticker, basis, now, gain, ch: changeByKey.get(`${h.c}|${h.p ?? ""}`), last: !h.p ? data.last[h.c] : undefined };
    });
    const filtered = qq ? list.filter((r) => (r.ticker ?? "").toLowerCase().includes(qq) || r.h.n.toLowerCase().includes(qq)) : list;
    const moveSize = (r: (typeof list)[number]) => (r.ch ? Math.abs(tradedValue(r.ch)) : 0);
    return [...filtered].sort((a, b) =>
      sort === "gain"
        ? (b.gain ?? -Infinity) - (a.gain ?? -Infinity)
        : sort === "change"
          ? moveSize(b) - moveSize(a)
          : sort === "name"
            ? (a.ticker ?? a.h.n).localeCompare(b.ticker ?? b.h.n)
            : b.h.v - a.h.v,
    );
  }, [detail, data, changeByKey, query, sort]);
  const maxWeight = detail.holdings[0] && detail.total > 0 ? detail.holdings[0].v / detail.total : 1;

  return (
    <section className="space-y-3">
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

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-card">
        <table className="w-full min-w-[66rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-3 font-semibold">{c.company}</th>
              <th className="px-3 py-3 font-semibold">{c.weight}</th>
              <th className="px-3 py-3 text-right font-semibold">{c.marketValue}</th>
              <th className="px-3 py-3 text-right font-semibold" title={c.avgCostHint}>
                {c.avgCost}*
              </th>
              <th className="px-3 py-3 text-right font-semibold">{c.priceNow}</th>
              <th className="px-3 py-3 text-right font-semibold">{c.gain}</th>
              <th className="px-3 py-3 font-semibold">{c.thisQuarter}</th>
              <th className="px-3 py-3 font-semibold">{c.lastTrade}</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((r, i) => {
              const w = detail.total > 0 ? r.h.v / detail.total : 0;
              return (
                <tr
                  key={`${r.h.c}|${r.h.p ?? ""}|${r.h.t}`}
                  className={cn("animate-rise group transition-colors hover:bg-muted/40", r.ticker && "cursor-pointer")}
                  style={rise(i, 22)}
                  onClick={() => openChart(r.h.c)}
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <SecurityLogo ticker={r.ticker} name={r.h.n} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{r.ticker ?? r.h.c}</span>
                          {r.h.p ? <span className="rounded border border-amber-500/40 px-1 text-[10px] font-semibold text-amber-400">{r.h.p}</span> : null}
                          {r.gain != null && r.gain < 0 ? (
                            <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400" title={c.belowCostHint}>
                              {c.belowCost}
                            </span>
                          ) : null}
                        </div>
                        <p className="max-w-56 truncate text-xs text-muted-foreground">{r.h.n}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                        <div className="animate-bar-grow h-full rounded-full bg-primary" style={{ width: `${(w / maxWeight) * 100}%`, ...rise(i, 22) }} />
                      </div>
                      <span className="w-12 text-right tabular-nums">{pct(w, 2)}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {money(r.h.v, bg)}
                    <p className="text-[11px] text-muted-foreground">
                      {count(r.h.s, bg)} {c.shares.toLowerCase()}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums" title={c.avgCostHint}>
                    {r.basis ? price(r.basis.avgCost, bg) : "—"}
                    {r.basis ? (
                      <p className="text-[11px] text-muted-foreground">
                        {c.since} {quarterLabel(r.basis.since)}
                        {r.basis.fromStart ? "*" : ""}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {r.now ? price(r.now, bg) : r.h.t === "SH" && r.h.s > 0 && !r.h.p ? <span className="text-muted-foreground">{price(r.h.v / r.h.s, bg)}</span> : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.gain != null ? (
                      <span
                        className={cn(
                          "inline-block rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
                          r.gain >= 0 ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400",
                        )}
                      >
                        {r.gain >= 0 ? "+" : "−"}
                        {Math.abs(r.gain * 100).toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">{detail.previous ? <ChangeBadge ch={r.ch} c={c} /> : null}</td>
                  <td className="px-3 py-2.5 text-xs">
                    {r.last ? (
                      <div className="flex flex-col items-start gap-0.5">
                        <ChangeBadge ch={r.last.change} c={c} compact />
                        <span className="text-[11px] text-muted-foreground">{quarterLabel(r.last.period)}</span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                      {r.ticker ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openChart(r.h.c);
                          }}
                          title={c.priceChart}
                          aria-label={`${c.priceChart}: ${r.ticker}`}
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-primary"
                        >
                          <LineChart className="size-4" aria-hidden />
                        </button>
                      ) : null}
                      {r.h.p ? null : (
                        <Link
                          href={historyHref(r.h.c)}
                          scroll={false}
                          onClick={(e) => e.stopPropagation()}
                          title={c.historyOf}
                          aria-label={`${c.historyOf}: ${r.h.n}`}
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-primary"
                        >
                          <History className="size-4" aria-hidden />
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">{c.noResults}</p> : null}
      </div>
      <p className="text-xs text-muted-foreground">* {c.avgCostHint}</p>

      {detail.changes.some((ch) => ch.kind === "sold") ? (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <h3 className="text-sm font-semibold">{c.kinds.sold}</h3>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {detail.changes
              .filter((ch) => ch.kind === "sold")
              .map((ch, i) => {
                const t = data.tickers[ch.c]?.ticker ?? null;
                return (
                  <li key={`${ch.c}|${ch.p ?? ""}`} className="animate-rise" style={rise(i)}>
                    <button
                      type="button"
                      onClick={() => openChart(ch.c)}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-border/70 p-2.5 text-left transition-colors hover:bg-muted/50"
                    >
                      <SecurityLogo ticker={t} name={ch.n} size="xs" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{t ?? ch.c}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{ch.n}</span>
                      </span>
                      <span className="text-right text-xs tabular-nums text-red-400">
                        −{count(ch.ps, bg)}
                        <span className="block text-muted-foreground">{money(ch.pv, bg)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Activity({ data, c, bg, openChart }: { data: InvestorViewData; c: Txt; bg: boolean; openChart: (cusip: string) => void }) {
  const [shown, setShown] = useState(6);
  return (
    <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-px before:bg-border">
      {data.activity.slice(0, shown).map((a, idx) => {
        const trades = a.changes.filter((ch) => Math.abs(tradedShares(ch)) >= 1);
        const buys = trades.filter((ch) => tradedShares(ch) > 0).length;
        const sells = trades.length - buys;
        const net = trades.reduce((s, ch) => s + tradedValue(ch), 0);
        return (
          <section key={a.period} className="animate-rise relative" style={rise(idx, 60)}>
            <span className="absolute -left-[1.3rem] top-4 size-3 rounded-full border-2 border-card bg-primary shadow" aria-hidden />
            <div className="rounded-2xl border border-border bg-card shadow-card">
              <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-3">
                <h3 className="text-base font-semibold">{quarterLabel(a.period)}</h3>
                <span className="text-xs text-muted-foreground">{money(a.total, bg)}</span>
                <span className="ml-auto flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-400">{c.buys(buys)}</span>
                  <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-red-400">{c.sells(sells)}</span>
                  {trades.length ? (
                    <span className={cn("rounded-full px-2 py-0.5", net >= 0 ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400")}>
                      {c.net} {net >= 0 ? "+" : "−"}
                      {money(Math.abs(net), bg)}
                    </span>
                  ) : null}
                </span>
              </header>
              {a.changes.length ? (
                <ul className="divide-y divide-border/60">
                  {a.changes.map((ch) => {
                    const t = data.tickers[ch.c]?.ticker ?? null;
                    const tv = tradedValue(ch);
                    const ts = tradedShares(ch);
                    return (
                      <li key={`${ch.c}|${ch.p ?? ""}`}>
                        <button
                          type="button"
                          onClick={() => openChart(ch.c)}
                          className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40 sm:grid-cols-[auto_1fr_8rem_7rem_6rem]"
                        >
                          <SecurityLogo ticker={t} name={ch.n} />
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{t ?? ch.c}</span>
                              <ChangeBadge ch={ch} c={c} />
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">{ch.n}</span>
                          </span>
                          <span className={cn("text-right text-sm tabular-nums", ts > 0 ? "text-emerald-400" : ts < 0 ? "text-red-400" : "text-muted-foreground")}>
                            {Math.abs(ts) < 1 ? "—" : `${ts > 0 ? "+" : "−"}${count(Math.abs(ts), bg)}`}
                            <span className="block text-[11px] text-muted-foreground">{c.sharesChange}</span>
                          </span>
                          <span className="hidden text-right text-sm tabular-nums sm:block">
                            {tv ? money(Math.abs(tv), bg) : "—"}
                            <span className="block text-[11px] text-muted-foreground">{c.tradeValue}</span>
                          </span>
                          <span className="hidden text-right text-sm tabular-nums sm:block">
                            {tv && a.total > 0 ? pct(Math.abs(tv) / a.total, 2) : "—"}
                            <span className="block text-[11px] text-muted-foreground">{c.portfolioImpact}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-4 py-3 text-sm text-muted-foreground">{a.previous ? c.noChanges : c.firstReport}</p>
              )}
            </div>
          </section>
        );
      })}
      {data.activity.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + 8)} className="text-sm font-medium text-primary hover:underline">
          {c.showMore}
        </button>
      ) : null}
    </div>
  );
}

function StockHistory({
  history,
  stock,
  ticker,
  c,
  bg,
  openChart,
}: {
  history: HoldingPoint[];
  stock: { c: string; n: string | null };
  ticker: string | null;
  c: Txt;
  bg: boolean;
  openChart: () => void;
}) {
  const first = history.findIndex((h) => h.s > 0);
  const rows = (first < 0 ? [] : history.slice(first)).map((r) => ({ ...r, label: quarterLabel(r.period) }));
  return (
    <section className="space-y-4">
      <div className="animate-rise flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
        <SecurityLogo ticker={ticker} name={stock.n ?? stock.c} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{ticker ?? stock.c}</p>
          <p className="truncate text-sm text-muted-foreground">{stock.n}</p>
        </div>
        {ticker ? (
          <button
            type="button"
            onClick={openChart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <LineChart className="size-4" aria-hidden />
            {c.priceChart}
          </button>
        ) : null}
      </div>
      <div className="animate-rise rounded-2xl border border-border bg-card p-4 shadow-card" style={rise(1, 80)}>
        <h3 className="text-sm font-semibold">{c.held}</h3>
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} minTickGap={24} />
              <YAxis orientation="right" width={64} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => count(v, bg)} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={({ active, payload }) => {
                  const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                  if (!r) return null;
                  return (
                    <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg">
                      <p className="text-muted-foreground">{r.label}</p>
                      <p className="font-semibold tabular-nums">{r.s > 0 ? count(r.s, bg) : c.notHeld}</p>
                      {r.v > 0 ? (
                        <p className="tabular-nums text-muted-foreground">
                          {money(r.v, bg)} · {pct(r.v / r.total, 2)}
                        </p>
                      ) : null}
                    </div>
                  );
                }}
              />
              <Bar dataKey="s" radius={[4, 4, 0, 0]} animationDuration={900}>
                {rows.map((r, i) => {
                  const prev = rows[i - 1];
                  return <Cell key={r.period} fill={!prev || r.s >= prev.s ? "var(--series-green)" : "var(--series-red)"} fillOpacity={0.8} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-card">
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-2.5 font-semibold">{c.choose}</th>
              <th className="px-3 py-2.5 text-right font-semibold">{c.held}</th>
              <th className="px-3 py-2.5 text-right font-semibold">{c.marketValue}</th>
              <th className="px-3 py-2.5 text-right font-semibold">{c.weight}</th>
              <th className="px-3 py-2.5 text-right font-semibold">{c.sharesChange}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {[...rows].reverse().map((r, i, arr) => {
              const prev = arr[i + 1];
              const diff = prev ? r.s - prev.s : r.s;
              return (
                <tr key={r.period} className="hover:bg-muted/30">
                  <td className="px-4 py-2 tabular-nums">{r.label}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.s > 0 ? count(r.s, bg) : c.notHeld}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.v > 0 ? money(r.v, bg) : "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.total > 0 && r.v > 0 ? pct(r.v / r.total, 2) : "—"}</td>
                  <td className={cn("px-3 py-2 text-right tabular-nums", diff > 0 ? "text-emerald-400" : diff < 0 ? "text-red-400" : "text-muted-foreground")}>
                    {diff === 0 ? "—" : `${diff > 0 ? "+" : "−"}${count(Math.abs(diff), bg)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
