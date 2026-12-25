"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { chartTooltipProps } from "@/lib/chartTooltip";
import type { AnalyticsReport, UserTimelineEvent } from "@/lib/analytics/store";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

const RANGES = [1, 7, 30, 90, 365] as const;

const TEXT = {
  en: {
    title: "Site statistics",
    sub: "Visitors and signed-in users who are not admins. Admins and bots are never counted.",
    range: { 1: "24 h", 7: "7 days", 30: "30 days", 90: "90 days", 365: "1 year" } as Record<number, string>,
    visitors: "Visitors",
    sessions: "Visits",
    views: "Page views",
    signedIn: "Signed-in users",
    registered: "Accounts",
    newUsers: "New users",
    activeNow: "Online now",
    avgVisit: "Avg. visit",
    bounce: "Left after 1 page",
    returning: "Returning visitors",
    perDay: "Per day",
    sections: "Pages (tabs)",
    features: "Features used",
    stocks: "Stocks opened",
    countries: "Countries",
    devices: "Devices",
    browsers: "Browsers",
    os: "Systems",
    referrers: "Came from",
    hours: "Page views by hour (Sofia time)",
    users: "Accounts",
    usersSub: "Click an account to see what it did.",
    colUser: "User",
    colLast: "Last visit",
    colFirst: "First visit",
    colVisits: "Visits",
    colViews: "Views",
    colFeatures: "Actions",
    colTime: "Time",
    colTop: "Most used",
    colPortfolio: "Portfolio",
    never: "not yet",
    timeline: "Latest activity",
    loading: "Loading…",
    error: "Could not load the statistics.",
    empty: "No data yet. Statistics start from the first visit after this release.",
    uses: "uses",
    people: "people",
    avgTime: "avg time",
    viewed: "opened",
    holdings: "holdings",
    watch: "watchlist",
  },
  bg: {
    title: "Статистика на сайта",
    sub: "Посетители и влезли потребители, които не са админи. Админи и ботове не се броят.",
    range: { 1: "24 ч", 7: "7 дни", 30: "30 дни", 90: "90 дни", 365: "1 година" } as Record<number, string>,
    visitors: "Посетители",
    sessions: "Посещения",
    views: "Отворени страници",
    signedIn: "Влезли потребители",
    registered: "Акаунти",
    newUsers: "Нови потребители",
    activeNow: "Онлайн сега",
    avgVisit: "Средно посещение",
    bounce: "Тръгнали след 1 страница",
    returning: "Връщащи се",
    perDay: "По дни",
    sections: "Страници (табове)",
    features: "Използвани функции",
    stocks: "Отворени акции",
    countries: "Държави",
    devices: "Устройства",
    browsers: "Браузъри",
    os: "Системи",
    referrers: "Откъде идват",
    hours: "Отворени страници по час (софийско време)",
    users: "Акаунти",
    usersSub: "Натисни акаунт, за да видиш какво е правил.",
    colUser: "Потребител",
    colLast: "Последно",
    colFirst: "Първо",
    colVisits: "Посещения",
    colViews: "Страници",
    colFeatures: "Действия",
    colTime: "Време",
    colTop: "Най-ползвано",
    colPortfolio: "Портфейл",
    never: "още не",
    timeline: "Последна активност",
    loading: "Зарежда…",
    error: "Статистиката не можа да се зареди.",
    empty: "Още няма данни. Статистиката започва от първото посещение след тази версия.",
    uses: "пъти",
    people: "души",
    avgTime: "средно",
    viewed: "отворени",
    holdings: "позиции",
    watch: "наблюдавани",
  },
} as const;

const SECTION_NAMES: Record<string, { en: string; bg: string }> = {
  home: { en: "Home", bg: "Начало" },
  dashboard: { en: "Dashboard", bg: "Табло" },
  stock: { en: "Stock analysis", bg: "Анализ на акция" },
  compare: { en: "Compare", bg: "Сравнение" },
  dcf: { en: "DCF calculator", bg: "DCF калкулатор" },
  "dividend-calculator": { en: "Dividend calculator", bg: "Дивидентен калкулатор" },
  watchlist: { en: "Watchlist", bg: "Наблюдавани" },
  portfolio: { en: "Portfolio", bg: "Портфейл" },
  events: { en: "Events", bg: "Събития" },
  reads: { en: "Reads", bg: "Статии" },
  login: { en: "Sign-in page", bg: "Вход" },
  other: { en: "Other", bg: "Други" },
};

const FEATURE_NAMES: Record<string, { en: string; bg: string }> = {
  "search.submit": { en: "Searched a ticker", bg: "Търсене на акция" },
  "watchlist.add": { en: "Added to watchlist", bg: "Добавяне в наблюдавани" },
  "watchlist.remove": { en: "Removed from watchlist", bg: "Махане от наблюдавани" },
  "chart.range": { en: "Price chart: changed range", bg: "Графика на цената: смяна на период" },
  "chart.measure": { en: "Price chart: measured a move", bg: "Графика на цената: измерване" },
  "fundamentals.freq": { en: "Charts: annual / quarterly", bg: "Графики: годишно / тримесечно" },
  "fundamentals.range": { en: "Charts: time range", bg: "Графики: период" },
  "segments.toggle": { en: "Business lines: switched a line", bg: "Бизнеси: включване/изключване" },
  "quickview.open": { en: "Quick view: opened a stock", bg: "Бърз преглед: отворена акция" },
  "quickview.full": { en: "Quick view: opened full analysis", bg: "Бърз преглед: към пълния анализ" },
  "stock.refresh": { en: "Stock: refresh data", bg: "Акция: обнови данните" },
  "currency.switch": { en: "Switched USD / EUR", bg: "Смяна USD / EUR" },
  "language.switch": { en: "Switched language", bg: "Смяна на език" },
  "portfolio.refresh": { en: "Portfolio: refresh", bg: "Портфейл: обнови" },
  "portfolio.export": { en: "Portfolio: CSV export", bg: "Портфейл: експорт CSV" },
  "portfolio.tab": { en: "Portfolio: holdings / dividends tab", bg: "Портфейл: таб позиции / дивиденти" },
  "portfolio.t212Connect": { en: "Connected Trading 212", bg: "Свързан Trading 212" },
  "portfolio.addHolding": { en: "Portfolio: added a holding", bg: "Портфейл: добавена позиция" },
  "compare.add": { en: "Compare: added a stock", bg: "Сравнение: добавена акция" },
  "dcf.run": { en: "DCF: calculated", bg: "DCF: изчисление" },
  "dividendCalc.run": { en: "Dividend calculator: calculated", bg: "Дивидентен калкулатор: изчисление" },
  "auth.signIn": { en: "Signed in", bg: "Вход" },
  "auth.signOut": { en: "Signed out", bg: "Изход" },
};

function duration(ms: number, bg: boolean): string {
  if (!ms || ms < 1000) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} ${bg ? "сек" : "s"}`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} ${bg ? "мин" : "min"}`;
  const h = Math.floor(m / 60);
  return `${h} ${bg ? "ч" : "h"} ${m % 60} ${bg ? "мин" : "min"}`;
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-border bg-card p-4", className)}>
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Ranked list with a bar behind each row showing its share of the largest. */
function Ranked({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">—</p>;
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.label} className="relative overflow-hidden rounded-md px-2 py-1.5 text-sm">
          <span className="absolute inset-y-0 left-0 rounded-md bg-primary/12" style={{ width: `${(r.value / max) * 100}%` }} aria-hidden />
          <span className="relative flex items-baseline justify-between gap-3 max-sm:flex-wrap max-sm:gap-y-0">
            <span className="min-w-0 truncate max-sm:basis-full">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">{r.value.toLocaleString()}</span>
              {r.note ? <span className="ml-1.5 text-xs">{r.note}</span> : null}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function AnalyticsClient() {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const [days, setDays] = useState<number>(30);
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState(false);
  const [openUser, setOpenUser] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<UserTimelineEvent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/analytics?days=${days}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<AnalyticsReport>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (cancelled) return;
        setReport(d);
        setError(false);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [days]);

  const showUser = useCallback((id: string) => {
    setOpenUser((cur) => (cur === id ? null : id));
    setTimeline(null);
    fetch(`/api/admin/analytics/user?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ events: UserTimelineEvent[] }>) : Promise.reject(new Error())))
      .then((d) => setTimeline(d.events))
      .catch(() => setTimeline([]));
  }, []);

  const sectionName = useCallback((k: string) => SECTION_NAMES[k]?.[bg ? "bg" : "en"] ?? k, [bg]);
  const featureName = useCallback((k: string) => FEATURE_NAMES[k]?.[bg ? "bg" : "en"] ?? k, [bg]);
  const date = useCallback(
    (iso: string | null) =>
      iso
        ? new Date(iso).toLocaleString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
        : c.never,
    [bg, c.never],
  );

  const dailyRows = useMemo(
    () =>
      (report?.daily ?? []).map((d) => ({
        ...d,
        label: new Date(`${d.date}T12:00:00Z`).toLocaleDateString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short" }),
      })),
    [report, bg],
  );
  const hourRows = useMemo(() => {
    const m = new Map((report?.hours ?? []).map((h) => [h.hour, h.views]));
    return Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, "0"), views: m.get(h) ?? 0 }));
  }, [report]);

  const tooltipStyle = chartTooltipProps;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{c.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{c.sub}</p>
        </div>
        <div className="flex rounded-lg border border-border p-0.5 max-sm:w-full" role="tablist">
          {RANGES.map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={days === d}
              onClick={() => {
                setDays(d);
                setError(false);
              }}
              className={cn(
                "min-h-8 rounded-md px-3 text-xs font-medium max-lg:min-h-[44px] max-sm:flex-1 max-sm:whitespace-nowrap max-sm:px-1",
                days === d ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c.range[d]}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="text-sm text-red-400">{c.error}</p> : null}
      {!report && !error ? <p className="text-sm text-muted-foreground">{c.loading}</p> : null}

      {report ? (
        <>
          {report.totals.views === 0 ? <p className="text-sm text-muted-foreground">{c.empty}</p> : null}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Tile label={c.visitors} value={report.totals.visitors.toLocaleString()} hint={`${c.returning}: ${report.totals.returningVisitors}`} />
            <Tile label={c.sessions} value={report.totals.sessions.toLocaleString()} />
            <Tile label={c.views} value={report.totals.views.toLocaleString()} />
            <Tile label={c.avgVisit} value={duration(report.totals.avgSessionMs, bg)} hint={`${c.bounce}: ${Math.round(report.totals.bounceRate * 100)}%`} />
            <Tile label={c.activeNow} value={report.totals.activeNow.toLocaleString()} />
            <Tile label={c.signedIn} value={report.totals.signedInUsers.toLocaleString()} />
            <Tile label={c.registered} value={report.totals.registeredUsers.toLocaleString()} />
            <Tile label={c.newUsers} value={report.totals.newUsers.toLocaleString()} />
          </div>

          <Panel title={c.perDay}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyRows} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeOpacity={0.4} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                  <Tooltip {...tooltipStyle} />
                  <Area type="monotone" dataKey="views" name={c.views} stroke="var(--series-violet)" fill="var(--series-violet)" fillOpacity={0.12} isAnimationActive={false} />
                  <Area type="monotone" dataKey="visitors" name={c.visitors} stroke="var(--series-blue)" fill="var(--series-blue)" fillOpacity={0.18} isAnimationActive={false} />
                  <Area type="monotone" dataKey="users" name={c.signedIn} stroke="var(--series-green)" fill="none" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title={c.sections}>
              <Ranked
                rows={report.sections.map((s) => ({
                  label: sectionName(s.key),
                  value: s.views,
                  note: `${s.visitors} ${c.people} · ${c.avgTime} ${duration(s.avgMs, bg)}`,
                }))}
              />
            </Panel>
            <Panel title={c.features}>
              <Ranked rows={report.features.map((f) => ({ label: featureName(f.key), value: f.uses, note: `${f.visitors} ${c.people}` }))} />
            </Panel>
            <Panel title={c.stocks}>
              <Ranked rows={report.stocks.map((s) => ({ label: s.key, value: s.views, note: `${s.visitors} ${c.people}` }))} />
            </Panel>
          </div>

          <Panel title={c.hours}>
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourRows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} tickLine={false} axisLine={false} interval={1} />
                  <YAxis hide allowDecimals={false} />
                  <Tooltip {...tooltipStyle} cursor={{ fill: "var(--muted)", fillOpacity: 0.3 }} />
                  <Bar dataKey="views" name={c.views} fill="var(--series-blue)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Panel title={c.countries}>
              <Ranked rows={report.countries.map((r) => ({ label: r.key, value: r.visitors }))} />
            </Panel>
            <Panel title={c.referrers}>
              <Ranked rows={report.referrers.map((r) => ({ label: r.key, value: r.visitors }))} />
            </Panel>
            <Panel title={c.devices}>
              <Ranked rows={report.devices.map((r) => ({ label: r.key, value: r.visitors }))} />
            </Panel>
            <Panel title={c.browsers}>
              <Ranked rows={report.browsers.map((r) => ({ label: r.key, value: r.visitors }))} />
            </Panel>
            <Panel title={c.os}>
              <Ranked rows={report.os.map((r) => ({ label: r.key, value: r.visitors }))} />
            </Panel>
          </div>

          <Panel title={`${c.users} (${report.users.length})`}>
            <p className="-mt-2 mb-3 text-xs text-muted-foreground">{c.usersSub}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">{c.colUser}</th>
                    <th className="px-3 py-2 font-medium">{c.colLast}</th>
                    <th className="px-3 py-2 font-medium">{c.colFirst}</th>
                    <th className="px-3 py-2 text-right font-medium">{c.colVisits}</th>
                    <th className="px-3 py-2 text-right font-medium">{c.colViews}</th>
                    <th className="px-3 py-2 text-right font-medium">{c.colFeatures}</th>
                    <th className="px-3 py-2 text-right font-medium">{c.colTime}</th>
                    <th className="px-3 py-2 font-medium">{c.colTop}</th>
                    <th className="py-2 pl-3 font-medium">{c.colPortfolio}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {report.users.map((u) => (
                    <Fragment key={u.id}>
                      <tr className="cursor-pointer hover:bg-muted/30" onClick={() => showUser(u.id)} aria-expanded={openUser === u.id}>
                        <td className="py-2 pr-3">
                          <div className="flex min-w-0 items-center gap-2">
                            {u.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={u.image} alt="" className="size-7 shrink-0 rounded-full" referrerPolicy="no-referrer" />
                            ) : (
                              <span className="size-7 shrink-0 rounded-full bg-muted" aria-hidden />
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-medium">{u.name ?? "—"}</p>
                              <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{date(u.lastSeen)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{date(u.firstSeen)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{u.sessions}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{u.views}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{u.features}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{duration(u.timeMs, bg)}</td>
                        <td className="px-3 py-2">{u.topSection ? sectionName(u.topSection) : "—"}</td>
                        <td className="whitespace-nowrap py-2 pl-3 text-xs text-muted-foreground">
                          {u.holdings} {c.holdings} · {u.watchlist} {c.watch}
                          {u.t212 ? " · T212" : ""}
                        </td>
                      </tr>
                      {openUser === u.id ? (
                        <tr>
                          <td colSpan={9} className="bg-muted/20 px-3 py-3">
                            <p className="mb-2 text-xs font-semibold">{c.timeline}</p>
                            {timeline == null ? (
                              <p className="text-xs text-muted-foreground">{c.loading}</p>
                            ) : timeline.length === 0 ? (
                              <p className="text-xs text-muted-foreground">—</p>
                            ) : (
                              <ol className="max-h-80 space-y-1 overflow-y-auto text-xs">
                                {timeline.map((e, i) => (
                                  <li key={i} className="flex gap-3">
                                    <span className="w-28 shrink-0 tabular-nums text-muted-foreground">{date(e.at)}</span>
                                    <span className="min-w-0">
                                      {e.kind === "feature"
                                        ? featureName(e.name ?? "")
                                        : e.kind === "leave"
                                          ? `${sectionName(e.section)} · ${duration(e.durationMs ?? 0, bg)}`
                                          : `${c.viewed} ${e.path}`}
                                      {e.detail ? (
                                        <span className="ml-1.5 text-muted-foreground">
                                          {Object.entries(e.detail)
                                            .map(([k, v]) => `${k}: ${String(v)}`)
                                            .join(", ")}
                                        </span>
                                      ) : null}
                                      {e.kind === "view" && (e.device || e.country) ? (
                                        <span className="ml-1.5 text-muted-foreground">
                                          ({[e.device, e.country].filter(Boolean).join(", ")})
                                        </span>
                                      ) : null}
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
