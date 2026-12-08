"use client";

import { ChevronRight, Users } from "lucide-react";
import Link from "next/link";

import { day, money, pct, quarterLabel } from "@/components/superinvestors/format";
import { useI18n } from "@/lib/i18n/LocaleProvider";

export type InvestorCard = {
  slug: string;
  person: string;
  firm: string;
  period: string | null;
  filedAt: string | null;
  total: number | null;
  positions: number | null;
  quarters: number;
  firstPeriod: string | null;
  changes: number;
  top: { c: string; n: string; ticker: string | null; weight: number; p: "PUT" | "CALL" | null }[];
};

const TEXT = {
  en: {
    title: "Superinvestors",
    intro:
      "Portfolios of well-known investors from the 13F reports their firms file with the SEC each quarter. A new report shows up here within hours of being filed; every past quarter is kept, so changes can be followed back for years.",
    value: "Portfolio",
    positions: "Positions",
    latest: "Latest report",
    filed: "filed",
    history: (n: number, from: string) => `${n} quarters since ${from}`,
    changes: (n: number) => `${n} changes last quarter`,
    collecting: "Data is being collected; it appears within a few hours.",
    unavailable: "The data could not be loaded right now. Try again in a minute.",
    note: "13F reports show positions at the end of each quarter and are filed up to 45 days later. Only US-listed stocks, ADRs, options and convertible notes are covered: no cash, foreign shares or short positions.",
  },
  bg: {
    title: "Суперинвеститори",
    intro:
      "Портфейлите на известни инвеститори от 13F отчетите, които фирмите им подават в SEC всяко тримесечие. Нов отчет се появява тук до няколко часа след подаването му; всяко минало тримесечие се пази, така че промените се виждат години назад.",
    value: "Портфейл",
    positions: "Позиции",
    latest: "Последен отчет",
    filed: "подаден",
    history: (n: number, from: string) => `${n} тримесечия от ${from}`,
    changes: (n: number) => `${n} промени последното тримесечие`,
    collecting: "Данните се събират; ще се появят до няколко часа.",
    unavailable: "Данните не могат да се заредят в момента. Опитай пак след минута.",
    note: "13F отчетите показват позициите в края на всяко тримесечие и се подават до 45 дни по-късно. Включени са само акции, ADR, опции и конвертируеми облигации, търгувани в САЩ: без кеш, чуждестранни акции и къси позиции.",
  },
} as const;

export function SuperInvestorsList({ cards, unavailable }: { cards: InvestorCard[]; unavailable: boolean }) {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const sorted = [...cards].sort((a, b) => (b.total ?? -1) - (a.total ?? -1));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <div className="max-w-3xl">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Users className="size-6 text-primary" aria-hidden />
          {c.title}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{c.intro}</p>
      </div>
      {unavailable ? <p className="text-sm text-amber-400">{c.unavailable}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((it) => (
          <Link
            key={it.slug}
            href={`/superinvestors/${it.slug}`}
            className="group flex flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">{it.person}</p>
                <p className="truncate text-xs text-muted-foreground">{it.firm}</p>
              </div>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
            </div>
            {it.period && it.total != null ? (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.value}</p>
                    <p className="font-semibold tabular-nums">{money(it.total, bg)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.positions}</p>
                    <p className="font-semibold tabular-nums">{it.positions}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.latest}</p>
                    <p className="font-semibold tabular-nums">{quarterLabel(it.period)}</p>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {it.filedAt ? `${c.filed} ${day(it.filedAt, bg)} · ` : ""}
                  {it.firstPeriod ? c.history(it.quarters, it.firstPeriod.slice(0, 4)) : ""}
                </p>
                <ul className="mt-3 space-y-1">
                  {it.top.map((h) => (
                    <li key={`${h.c}${h.p ?? ""}`} className="flex items-center gap-2 text-xs">
                      <span className="w-14 shrink-0 font-medium">{h.ticker ?? h.c.slice(0, 6)}</span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {h.n}
                        {h.p ? ` (${h.p})` : ""}
                      </span>
                      <span className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded bg-muted">
                        <span className="absolute inset-y-0 left-0 rounded bg-primary/70" style={{ width: `${Math.min(100, h.weight * 100)}%` }} />
                      </span>
                      <span className="w-12 shrink-0 text-right tabular-nums">{pct(h.weight)}</span>
                    </li>
                  ))}
                </ul>
                {it.changes ? <p className="mt-3 text-xs text-primary">{c.changes(it.changes)}</p> : null}
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">{c.collecting}</p>
            )}
          </Link>
        ))}
      </div>
      <p className="max-w-3xl text-xs text-muted-foreground">{c.note}</p>
    </div>
  );
}
