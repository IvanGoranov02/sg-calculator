"use client";

import { ArrowLeft, ExternalLink, History } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { count, day, filingUrl, money, pct, price, quarterLabel } from "@/components/superinvestors/format";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import type { SuperInvestor } from "@/lib/superinvestors/investors";
import { tradedShares, tradedValue, type Change } from "@/lib/superinvestors/portfolio";
import type { ActivityRow, HoldingPoint, PeriodDetail, PeriodSummary, TickerInfo } from "@/lib/superinvestors/store";
import { cn } from "@/lib/utils";

export type InvestorViewData = {
  periods: PeriodSummary[];
  detail: PeriodDetail | null;
  activity: ActivityRow[] | null;
  history: HoldingPoint[] | null;
  stock: { c: string; n: string | null } | null;
  tickers: Record<string, TickerInfo>;
  unavailable: boolean;
};

type Tab = "portfolio" | "activity" | "stock";

const TEXT = {
  en: {
    back: "Superinvestors",
    tabs: { portfolio: "Portfolio", activity: "Trades by quarter", stock: "Position history" },
    value: "Portfolio value",
    positions: "Positions",
    quarter: "Quarter",
    filed: "Filed",
    amended: "amended",
    comparedWith: "Compared with",
    firstReport: "first stored report",
    choose: "Quarter",
    company: "Company",
    weight: "% of portfolio",
    shares: "Shares",
    marketValue: "Value",
    reportedPrice: "Price at quarter end",
    change: "Change vs previous quarter",
    soldOut: "Sold out this quarter",
    kinds: { new: "New", add: "Added", reduce: "Reduced", sold: "Sold out", split: "Split" } as Record<Change["kind"], string>,
    splitHint: "The share count and the price moved by a split ratio: the stock was split between the two quarters. Only shares beyond the split are counted as traded.",
    action: "Action",
    sharesChange: "Shares change",
    tradeValue: "Approx. value traded",
    portfolioImpact: "% of portfolio",
    noChanges: "No changes reported this quarter.",
    showMore: "Show older quarters",
    held: "Held",
    noData: "Data for this investor is being collected; it appears within a few hours.",
    unavailable: "The data could not be loaded right now. Try again in a minute.",
    secLink: "Filing at the SEC",
    historyOf: "History of the position",
    notHeld: "not held",
    note: "From 13F reports filed with the SEC: positions at each quarter's end, filed up to 45 days later. Trades are the difference between two quarters (exact dates and prices are not reported); values use the quarter-end prices. Only US-listed stocks, ADRs, options and convertible notes are covered.",
  },
  bg: {
    back: "Суперинвеститори",
    tabs: { portfolio: "Портфейл", activity: "Сделки по тримесечия", stock: "История на позиция" },
    value: "Стойност на портфейла",
    positions: "Позиции",
    quarter: "Тримесечие",
    filed: "Подаден",
    amended: "поправен",
    comparedWith: "Сравнено с",
    firstReport: "първи записан отчет",
    choose: "Тримесечие",
    company: "Компания",
    weight: "% от портфейла",
    shares: "Акции",
    marketValue: "Стойност",
    reportedPrice: "Цена в края на тримесечието",
    change: "Промяна спрямо предишното тримесечие",
    soldOut: "Продадени изцяло това тримесечие",
    kinds: { new: "Нова", add: "Добавил", reduce: "Намалил", sold: "Продал изцяло", split: "Разделяне" } as Record<Change["kind"], string>,
    splitHint: "Броят акции и цената са се променили с коефициент на разделяне: акциите са разделени между двете тримесечия. За сделка се броят само акциите над разделянето.",
    action: "Действие",
    sharesChange: "Промяна в акциите",
    tradeValue: "Приблизителна стойност на сделката",
    portfolioImpact: "% от портфейла",
    noChanges: "Няма промени това тримесечие.",
    showMore: "Покажи по-стари тримесечия",
    held: "Държи",
    noData: "Данните за този инвеститор се събират; ще се появят до няколко часа.",
    unavailable: "Данните не могат да се заредят в момента. Опитай пак след минута.",
    secLink: "Отчетът в SEC",
    historyOf: "История на позицията",
    notHeld: "не държи",
    note: "От 13F отчетите към SEC: позициите в края на всяко тримесечие, подадени до 45 дни по-късно. Сделките са разликата между две тримесечия (точните дати и цени не се отчитат); стойностите са по цените в края на тримесечието. Включени са само акции, ADR, опции и конвертируеми облигации, търгувани в САЩ.",
  },
} as const;

type Txt = (typeof TEXT)["en"] | (typeof TEXT)["bg"];

function kindClass(kind: Change["kind"]) {
  return kind === "new" || kind === "add"
    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
    : kind === "split"
      ? "border-border bg-muted text-muted-foreground"
      : "border-red-500/40 bg-red-500/10 text-red-300";
}

function CompanyCell({ c, n, p, tickers }: { c: string; n: string; p: "PUT" | "CALL" | null; tickers: Record<string, TickerInfo> }) {
  const t = tickers[c]?.ticker ?? null;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        {t ? (
          <Link href={`/stock/${encodeURIComponent(t)}`} className="font-medium hover:text-primary">
            {t}
          </Link>
        ) : (
          <span className="font-medium text-muted-foreground">{c}</span>
        )}
        {p ? <span className="rounded border border-amber-500/40 px-1 text-[10px] font-semibold text-amber-300">{p}</span> : null}
      </div>
      <p className="max-w-64 truncate text-xs text-muted-foreground">{n}</p>
    </div>
  );
}

function splitLabel(k: number): string {
  return k >= 1 ? `${Math.round(k)}:1` : `1:${Math.round(1 / k)}`;
}

function ChangeBadge({ ch, c }: { ch: Change | undefined; c: Txt }) {
  if (!ch) return <span className="text-xs text-muted-foreground">—</span>;
  const rel = ch.ps > 0 && ch.s > 0 ? tradedShares(ch) / (ch.ps * (ch.split ?? 1)) : null;
  return (
    <span
      className={cn("inline-flex items-center whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium", kindClass(ch.kind))}
      title={ch.split ? c.splitHint : undefined}
    >
      {c.kinds[ch.kind]}
      {rel != null && ch.kind !== "split" ? ` ${rel > 0 ? "+" : ""}${pct(rel, Math.abs(rel) < 0.1 ? 1 : 0)}` : ""}
      {ch.split ? ` · ${splitLabel(ch.split)}` : ""}
    </span>
  );
}

export function SuperInvestorView({ investor, tab, data }: { investor: SuperInvestor; tab: Tab; data: InvestorViewData }) {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const router = useRouter();
  const [shown, setShown] = useState(8);
  const d = data.detail;
  const base = `/superinvestors/${investor.slug}`;
  const q = d ? `q=${d.period}` : "";
  const href = (t: Tab, extra = "") => `${base}?${[q, t === "portfolio" ? "" : `tab=${t}`, extra].filter(Boolean).join("&")}`;

  const changeByKey = new Map((d?.changes ?? []).map((ch) => [`${ch.c}|${ch.p ?? ""}`, ch]));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <Link href="/superinvestors" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {c.back}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{investor.person}</h1>
          <p className="text-sm text-muted-foreground">{investor.firm}</p>
        </div>
        {data.periods.length ? (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            {c.choose}
            <select
              value={d?.period ?? ""}
              onChange={(e) => router.push(`${base}?${[`q=${e.target.value}`, tab === "portfolio" ? "" : `tab=${tab}`, tab === "stock" && data.stock ? `stock=${data.stock.c}` : ""].filter(Boolean).join("&")}`)}
              className="h-9 rounded-lg border border-border bg-card px-2 text-sm text-foreground"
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

      {data.unavailable ? <p className="text-sm text-amber-400">{c.unavailable}</p> : null}
      {!data.unavailable && !d ? <p className="text-sm text-muted-foreground">{c.noData}</p> : null}

      {d ? (
        <>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.value}</p>
              <p className="text-lg font-semibold tabular-nums">{money(d.total, bg)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.positions}</p>
              <p className="text-lg font-semibold tabular-nums">{d.positions}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.quarter}</p>
              <p className="text-lg font-semibold tabular-nums">{quarterLabel(d.period)}</p>
              <p className="text-xs text-muted-foreground">
                {c.comparedWith}: {d.previous ? quarterLabel(d.previous) : c.firstReport}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.filed}</p>
              <p className="text-lg font-semibold tabular-nums">{d.filedAt ? day(d.filedAt, bg) : "—"}</p>
              <p className="text-xs text-muted-foreground">
                {d.amendedAt ? `${c.amended} ${day(d.amendedAt, bg)} · ` : ""}
                {d.accessions[0] ? (
                  <a href={filingUrl(d.cik, d.accessions[0])} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">
                    {c.secLink}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1 border-b border-border" role="tablist">
            {(["portfolio", "activity", ...(tab === "stock" ? (["stock"] as const) : [])] as Tab[]).map((t) => (
              <Link
                key={t}
                href={t === "stock" && data.stock ? href("stock", `stock=${data.stock.c}`) : href(t)}
                role="tab"
                aria-selected={tab === t}
                className={cn(
                  "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {c.tabs[t]}
              </Link>
            ))}
          </div>

          {tab === "portfolio" ? (
            <>
              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full min-w-[52rem] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-3 py-2 font-semibold">#</th>
                      <th className="px-3 py-2 font-semibold">{c.company}</th>
                      <th className="px-3 py-2 text-right font-semibold">{c.weight}</th>
                      <th className="px-3 py-2 text-right font-semibold">{c.shares}</th>
                      <th className="px-3 py-2 text-right font-semibold">{c.marketValue}</th>
                      <th className="px-3 py-2 text-right font-semibold">{c.reportedPrice}</th>
                      <th className="px-3 py-2 font-semibold">{c.change}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {d.holdings.map((h, i) => (
                      <tr key={`${h.c}|${h.p ?? ""}|${h.t}`}>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">{i + 1}</td>
                        <td className="px-3 py-2">
                          <CompanyCell c={h.c} n={h.n} p={h.p} tickers={data.tickers} />
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{d.total > 0 ? pct(h.v / d.total, 2) : "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{count(h.s, bg)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(h.v, bg)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{h.t === "SH" && h.s > 0 ? price(h.v / h.s, bg) : "—"}</td>
                        <td className="px-3 py-2">{d.previous ? <ChangeBadge ch={changeByKey.get(`${h.c}|${h.p ?? ""}`)} c={c} /> : null}</td>
                        <td className="px-3 py-2 text-right">
                          {h.p ? null : (
                            <Link href={href("stock", `stock=${h.c}`)} title={c.historyOf} aria-label={`${c.historyOf}: ${h.n}`} className="text-muted-foreground hover:text-primary">
                              <History className="size-4" aria-hidden />
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {d.changes.some((ch) => ch.kind === "sold") ? (
                <div className="rounded-xl border border-border bg-card p-4">
                  <h2 className="text-sm font-semibold">{c.soldOut}</h2>
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {d.changes
                      .filter((ch) => ch.kind === "sold")
                      .map((ch) => (
                        <li key={`${ch.c}|${ch.p ?? ""}`} className="flex items-center justify-between gap-2">
                          <CompanyCell c={ch.c} n={ch.n} p={ch.p} tickers={data.tickers} />
                          <span className="whitespace-nowrap text-xs tabular-nums text-red-300">
                            −{count(ch.ps, bg)} · {money(ch.pv, bg)}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}

          {tab === "activity" && data.activity ? (
            <div className="space-y-4">
              {data.activity.slice(0, shown).map((a) => (
                <section key={a.period} className="rounded-xl border border-border bg-card">
                  <h2 className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-2.5">
                    <span className="text-sm font-semibold">{quarterLabel(a.period)}</span>
                    <span className="text-xs text-muted-foreground">
                      {money(a.total, bg)} · {c.comparedWith.toLowerCase()} {a.previous ? quarterLabel(a.previous) : c.firstReport}
                    </span>
                  </h2>
                  {a.changes.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[44rem] text-sm">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                            <th className="px-4 py-1.5 font-semibold">{c.action}</th>
                            <th className="px-3 py-1.5 font-semibold">{c.company}</th>
                            <th className="px-3 py-1.5 text-right font-semibold">{c.sharesChange}</th>
                            <th className="px-3 py-1.5 text-right font-semibold">{c.tradeValue}</th>
                            <th className="px-3 py-1.5 text-right font-semibold">{c.portfolioImpact}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {a.changes.map((ch) => {
                            const tv = tradedValue(ch);
                            const ts = tradedShares(ch);
                            return (
                              <tr key={`${ch.c}|${ch.p ?? ""}`}>
                                <td className="px-4 py-1.5">
                                  <ChangeBadge ch={ch} c={c} />
                                </td>
                                <td className="px-3 py-1.5">
                                  <CompanyCell c={ch.c} n={ch.n} p={ch.p} tickers={data.tickers} />
                                </td>
                                <td className={cn("px-3 py-1.5 text-right tabular-nums", ts > 0 ? "text-emerald-300" : ts < 0 ? "text-red-300" : "text-muted-foreground")}>
                                  {ts === 0 ? "—" : `${ts > 0 ? "+" : "−"}${count(Math.abs(ts), bg)}`}
                                </td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{tv ? money(Math.abs(tv), bg) : "—"}</td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{tv && a.total > 0 ? pct(Math.abs(tv) / a.total, 2) : "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="px-4 py-3 text-sm text-muted-foreground">{a.previous ? c.noChanges : c.firstReport}</p>
                  )}
                </section>
              ))}
              {data.activity.length > shown ? (
                <button type="button" onClick={() => setShown((n) => n + 12)} className="text-sm font-medium text-primary hover:underline">
                  {c.showMore}
                </button>
              ) : null}
            </div>
          ) : null}

          {tab === "stock" && data.history && data.stock ? (
            <StockHistory history={data.history} stock={data.stock} tickers={data.tickers} c={c} bg={bg} />
          ) : null}
        </>
      ) : null}

      <p className="max-w-3xl text-xs text-muted-foreground">{c.note}</p>
    </div>
  );
}

function StockHistory({
  history,
  stock,
  tickers,
  c,
  bg,
}: {
  history: HoldingPoint[];
  stock: { c: string; n: string | null };
  tickers: Record<string, TickerInfo>;
  c: Txt;
  bg: boolean;
}) {
  // From the first quarter it was held; quarters before that say nothing.
  const first = history.findIndex((h) => h.s > 0);
  const rows = first < 0 ? [] : history.slice(first);
  const maxShares = Math.max(1, ...rows.map((r) => r.s));
  return (
    <div className="space-y-3">
      <h2 className="text-base font-semibold">
        {c.historyOf}: <CompanyInline c={stock.c} n={stock.n} tickers={tickers} />
      </h2>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2 font-semibold">{c.quarter}</th>
              <th className="px-3 py-2 font-semibold">{c.shares}</th>
              <th className="px-3 py-2 text-right font-semibold">{c.marketValue}</th>
              <th className="px-3 py-2 text-right font-semibold">{c.weight}</th>
              <th className="px-3 py-2 text-right font-semibold">{c.sharesChange}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {[...rows].reverse().map((r, i, arr) => {
              const prev = arr[i + 1];
              const diff = prev ? r.s - prev.s : r.s;
              return (
                <tr key={r.period}>
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">{quarterLabel(r.period)}</td>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="relative h-2 w-32 shrink-0 overflow-hidden rounded bg-muted">
                        <span className="absolute inset-y-0 left-0 rounded bg-primary/70" style={{ width: `${(r.s / maxShares) * 100}%` }} />
                      </span>
                      <span className="tabular-nums">{r.s > 0 ? count(r.s, bg) : c.notHeld}</span>
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.v > 0 ? money(r.v, bg) : "—"}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.total > 0 && r.v > 0 ? pct(r.v / r.total, 2) : "—"}</td>
                  <td className={cn("px-3 py-1.5 text-right tabular-nums", diff > 0 ? "text-emerald-300" : diff < 0 ? "text-red-300" : "text-muted-foreground")}>
                    {diff === 0 ? "—" : `${diff > 0 ? "+" : "−"}${count(Math.abs(diff), bg)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompanyInline({ c, n, tickers }: { c: string; n: string | null; tickers: Record<string, TickerInfo> }) {
  const t = tickers[c]?.ticker;
  return (
    <span>
      {t ? (
        <Link href={`/stock/${encodeURIComponent(t)}`} className="hover:text-primary">
          {t}
        </Link>
      ) : (
        c
      )}
      {n ? <span className="ml-2 text-sm font-normal text-muted-foreground">{n}</span> : null}
    </span>
  );
}
