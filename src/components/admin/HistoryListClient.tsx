"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useI18n } from "@/lib/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

type Item = {
  symbol: string;
  name: string | null;
  years: number;
  yearFrom: string | null;
  yearTo: string | null;
  quarters: number;
  quarterFrom: string | null;
  quarterTo: string | null;
  sources: Record<string, number>;
  addedAt: string | null;
  recent: number;
  depth: number;
  currency: string | null;
};

type Filter = "all" | "recent" | "deep" | "alphavantage" | "derived" | "collecting";
type Sort = "added" | "oldest" | "periods" | "symbol";

const MAX_ROWS = 400;

const TEXT = {
  en: {
    title: "Collected history",
    intro:
      "Every company with stored statements: how far back its years and quarters reach, where they came from and when something was last added. Open a company to check its charts (choose “All years on record”).",
    search: "Search symbol or name",
    filters: { all: "All", recent: "New this week", deep: "15+ years", alphavantage: "With Alpha Vantage", derived: "With computed quarters", collecting: "Still collecting" },
    sort: "Sort",
    sorts: { added: "Last added", oldest: "Longest history", periods: "Most periods", symbol: "Symbol" },
    company: "Company",
    years: "Years",
    quarters: "Quarters",
    sources: "Sources",
    added: "Last added",
    thisWeek: (n: number) => `+${n} this week`,
    collecting: "collecting",
    summary: (n: number, deep: number, recent: number) => `${n} companies stored · ${deep} with 15+ years · ${recent} got new periods this week`,
    showing: (n: number, total: number) => `Showing the first ${n} of ${total}.`,
    loadError: "Could not load the list.",
    src: { sec: "SEC", yahoo: "Yahoo", "sec+yahoo": "SEC+Yahoo", alphavantage: "Alpha Vantage", release: "Release", derived: "Computed" } as Record<string, string>,
  },
  bg: {
    title: "Събрана история",
    intro:
      "Всички компании със записани отчети: докъде назад стигат годините и тримесечията, откъде са дошли и кога е добавено нещо за последно. Отвори компания, за да провериш графиките ѝ (избери „Всички години в записа“).",
    search: "Търси символ или име",
    filters: {
      all: "Всички",
      recent: "Нови тази седмица",
      deep: "15+ години",
      alphavantage: "С Alpha Vantage",
      derived: "С изчислени тримесечия",
      collecting: "Още се събират",
    },
    sort: "Подреди",
    sorts: { added: "Последно добавени", oldest: "Най-дълга история", periods: "Най-много периоди", symbol: "Символ" },
    company: "Компания",
    years: "Години",
    quarters: "Тримесечия",
    sources: "Източници",
    added: "Последно добавено",
    thisWeek: (n: number) => `+${n} тази седмица`,
    collecting: "събира се",
    summary: (n: number, deep: number, recent: number) => `${n} записани компании · ${deep} с 15+ години · ${recent} с нови периоди тази седмица`,
    showing: (n: number, total: number) => `Показани са първите ${n} от ${total}.`,
    loadError: "Списъкът не можа да се зареди.",
    src: { sec: "SEC", yahoo: "Yahoo", "sec+yahoo": "SEC+Yahoo", alphavantage: "Alpha Vantage", release: "Съобщение", derived: "Изчислени" } as Record<string, string>,
  },
} as const;

const yearsSpan = (from: string | null, to: string | null) => (from && to ? Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 : 0);

const span = (i: Item) => Math.max(yearsSpan(i.yearFrom, i.yearTo), yearsSpan(i.quarterFrom, i.quarterTo));

/** Admin list of what the fundamentals collection has stored, company by company. */
export function HistoryListClient() {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("added");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/history", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ items?: Item[]; error?: string }>)
      .then((j) => {
        if (!alive) return;
        if (!j.items) throw new Error(j.error ?? "load");
        setItems(j.items);
      })
      .catch(() => alive && setError(c.loadError));
    return () => {
      alive = false;
    };
  }, [c.loadError]);

  const counts = useMemo(
    () => ({
      all: items.length,
      recent: items.filter((i) => i.recent > 0).length,
      deep: items.filter((i) => span(i) >= 15).length,
      alphavantage: items.filter((i) => (i.sources.alphavantage ?? 0) > 0).length,
      derived: items.filter((i) => (i.sources.derived ?? 0) > 0).length,
      collecting: items.filter((i) => i.depth < 2).length,
    }),
    [items],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((i) => {
      if (q && !i.symbol.toLowerCase().includes(q) && !(i.name ?? "").toLowerCase().includes(q)) return false;
      if (filter === "recent") return i.recent > 0;
      if (filter === "deep") return span(i) >= 15;
      if (filter === "alphavantage") return (i.sources.alphavantage ?? 0) > 0;
      if (filter === "derived") return (i.sources.derived ?? 0) > 0;
      if (filter === "collecting") return i.depth < 2;
      return true;
    });
    const firstOf = (i: Item) => [i.yearFrom, i.quarterFrom].filter(Boolean).sort()[0] ?? "9999";
    list.sort((a, b) =>
      sort === "added"
        ? (b.addedAt ?? "").localeCompare(a.addedAt ?? "")
        : sort === "oldest"
          ? firstOf(a).localeCompare(firstOf(b))
          : sort === "periods"
            ? b.years + b.quarters - (a.years + a.quarters)
            : a.symbol.localeCompare(b.symbol),
    );
    return list;
  }, [items, filter, sort, query]);

  const day = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
  const range = (from: string | null, to: string | null, n: number) => (n ? `${from?.slice(0, 7)} → ${to?.slice(0, 7)} (${n})` : "—");

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{c.intro}</p>
        {items.length ? <p className="mt-2 text-sm font-medium">{c.summary(counts.all, counts.deep, counts.recent)}</p> : null}
      </div>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(c.filters) as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors max-lg:min-h-[44px]",
              filter === f ? "border-primary bg-primary/15 text-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {c.filters[f]} <span className="tabular-nums opacity-70">{counts[f]}</span>
          </button>
        ))}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={c.search}
          aria-label={c.search}
          className="h-8 min-w-48 flex-1 max-lg:min-h-[44px] rounded-lg border border-border bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs"
        />
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          {c.sort}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="h-8 rounded-lg border max-lg:min-h-[44px] border-border bg-card px-2 text-sm text-foreground"
          >
            {(Object.keys(c.sorts) as Sort[]).map((s) => (
              <option key={s} value={s}>
                {c.sorts[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2 font-semibold">{c.company}</th>
              <th className="px-3 py-2 font-semibold">{c.years}</th>
              <th className="px-3 py-2 font-semibold">{c.quarters}</th>
              <th className="px-3 py-2 font-semibold">{c.sources}</th>
              <th className="px-3 py-2 font-semibold">{c.added}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {shown.slice(0, MAX_ROWS).map((it) => (
              <tr key={it.symbol}>
                <td className="max-w-56 px-3 py-2">
                  <Link href={`/stock/${encodeURIComponent(it.symbol)}`} className="font-medium hover:text-primary">
                    {it.symbol}
                  </Link>
                  {it.depth < 2 ? <span className="ml-2 text-xs text-muted-foreground">({c.collecting})</span> : null}
                  <p className="truncate text-xs text-muted-foreground">
                    {it.name ?? ""}
                    {it.currency ? ` · ${it.currency}` : ""}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{range(it.yearFrom, it.yearTo, it.years)}</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{range(it.quarterFrom, it.quarterTo, it.quarters)}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(it.sources)
                      .sort((a, b) => b[1] - a[1])
                      .map(([s, n]) => (
                        <span
                          key={s}
                          className={cn(
                            "rounded border px-1.5 py-0.5 text-[11px] tabular-nums",
                            s === "derived" ? "border-amber-500/40 text-amber-300" : s === "alphavantage" ? "border-sky-500/40 text-sky-300" : "border-border text-muted-foreground",
                          )}
                        >
                          {c.src[s] ?? s} {n}
                        </span>
                      ))}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs">
                  {day(it.addedAt)}
                  {it.recent > 0 ? <span className="ml-2 text-emerald-400">{c.thisWeek(it.recent)}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length > MAX_ROWS ? <p className="text-xs text-muted-foreground">{c.showing(MAX_ROWS, shown.length)}</p> : null}
    </div>
  );
}
