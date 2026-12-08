"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LocaleProvider";

type Item = {
  slug: string;
  person: string;
  firm: string;
  checkedAt: string | null;
  waiting: number | null;
  failed: number;
  quarters: number;
  firstPeriod: string | null;
  latestPeriod: string | null;
  latestFiledAt: string | null;
};

const TEXT = {
  en: {
    title: "Superinvestors: collection",
    intro:
      "13F reports from the SEC are read by themselves 8 times a day: a new report shows up within hours of being filed, and older quarters (back to 1999 where the SEC has them) are filled in run by run. The button runs the collection now, until nothing is waiting.",
    run: "Collect now",
    stop: "Stop",
    investor: "Investor",
    quarters: "Quarters stored",
    latest: "Latest quarter",
    waiting: "Waiting",
    failed: "Unreadable",
    checked: "Last check",
    progress: (read: number, left: number) => `${read} filings read in this run, ${left} waiting`,
    loadError: "Could not load the state.",
    runError: "The run stopped because of an error. Press the button to continue.",
    failedHint: "Old text reports whose rows do not add up to the total they state are left out rather than stored wrong.",
  },
  bg: {
    title: "Суперинвеститори: събиране",
    intro:
      "13F отчетите от SEC се четат сами 8 пъти на ден: нов отчет се появява до няколко часа след подаването му, а по-старите тримесечия (до 1999 г., където SEC ги има) се допълват при всяко пускане. Бутонът пуска събирането веднага, докато нищо не чака.",
    run: "Събери сега",
    stop: "Спри",
    investor: "Инвеститор",
    quarters: "Записани тримесечия",
    latest: "Последно тримесечие",
    waiting: "Чакат",
    failed: "Нечетими",
    checked: "Последна проверка",
    progress: (read: number, left: number) => `${read} прочетени отчета в това пускане, ${left} чакат`,
    loadError: "Състоянието не можа да се зареди.",
    runError: "Пускането спря заради грешка. Натисни бутона, за да продължи.",
    failedHint: "Стари текстови отчети, чиито редове не дават обявения общ сбор, се пропускат, вместо да се запишат грешно.",
  },
} as const;

export function SuperInvestorsAdminClient() {
  const { locale } = useI18n();
  const bg = locale === "bg";
  const c = TEXT[bg ? "bg" : "en"];
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ read: number; left: number } | null>(null);
  const stopRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/superinvestors", { cache: "no-store" });
      const j = (await res.json()) as { items?: Item[]; error?: string };
      if (!res.ok || !j.items) throw new Error(j.error ?? "load");
      setItems(j.items);
      setError(null);
    } catch {
      setError(c.loadError);
    }
  }, [c.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run() {
    stopRef.current = false;
    setRunning(true);
    setError(null);
    let read = 0;
    let idle = 0;
    try {
      while (!stopRef.current) {
        const res = await fetch("/api/admin/superinvestors", { method: "POST" });
        if (!res.ok) throw new Error("run");
        const out = (await res.json()) as { read: number; failed: number; remaining: number };
        read += out.read + out.failed;
        setProgress({ read, left: out.remaining });
        void load();
        if (!out.remaining) break;
        idle = out.read + out.failed === 0 ? idle + 1 : 0;
        if (idle >= 3) break;
      }
    } catch {
      setError(c.runError);
    }
    setRunning(false);
    void load();
  }

  const day = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{c.intro}</p>
          <p className="mt-1 text-xs text-muted-foreground">{c.failedHint}</p>
          {progress ? (
            <p className="mt-2 flex items-center gap-2 text-sm" aria-live="polite">
              {running ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {c.progress(progress.read, progress.left)}
            </p>
          ) : null}
        </div>
        {running ? (
          <Button type="button" variant="outline" onClick={() => (stopRef.current = true)}>
            {c.stop}
          </Button>
        ) : (
          <Button type="button" onClick={() => void run()}>
            {c.run}
          </Button>
        )}
      </div>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2 font-semibold">{c.investor}</th>
              <th className="px-3 py-2 font-semibold">{c.quarters}</th>
              <th className="px-3 py-2 font-semibold">{c.latest}</th>
              <th className="px-3 py-2 text-right font-semibold">{c.waiting}</th>
              <th className="px-3 py-2 text-right font-semibold">{c.failed}</th>
              <th className="px-3 py-2 font-semibold">{c.checked}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {items.map((it) => (
              <tr key={it.slug}>
                <td className="px-3 py-2">
                  <Link href={`/superinvestors/${it.slug}`} className="font-medium hover:text-primary">
                    {it.person}
                  </Link>
                  <p className="text-xs text-muted-foreground">{it.firm}</p>
                </td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                  {it.quarters ? `${it.quarters} (${it.firstPeriod?.slice(0, 4)} →)` : "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                  {it.latestPeriod ?? "—"}
                  {it.latestFiledAt ? <span className="ml-1 text-xs text-muted-foreground">({it.latestFiledAt})</span> : null}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{it.waiting ?? "—"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{it.failed || "—"}</td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{day(it.checkedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
