"use client";

import { ArrowUpRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { CompanyIdentity } from "@/components/company/CompanyIdentity";
import { StockMetricChart, type PriceChartData } from "@/components/stock/StockMetricChart";
import { WatchlistToggle } from "@/components/watchlist/WatchlistToggle";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { track } from "@/lib/analytics/track";
import { formatCurrency, formatCurrencyCompact, formatVolume } from "@/lib/format";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import type { StockQuote } from "@/lib/stockAnalysisTypes";
import { tradedShares, type Change } from "@/lib/superinvestors/portfolio";
import { quarterStart, type TradeMarker } from "@/lib/tradeMarkers";
import { cn } from "@/lib/utils";

type QuickInvestor = {
  currency: string;
  marketCap: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  fiftyTwoWeekLow: number | null;
  fiftyTwoWeekHigh: number | null;
  dividendYield: number | null;
  averageDailyVolume3Month: number | null;
  beta: number | null;
  trailingEps: number | null;
};

type QuickData = PriceChartData & { quote: StockQuote; investor: QuickInvestor };

const TEXT = {
  en: {
    open: "Full analysis",
    loading: "Loading price…",
    error: "Could not load this stock right now.",
    marketCap: "Market cap",
    pe: "P/E (TTM)",
    fwdPe: "Forward P/E",
    range52: "52-week range",
    divYield: "Dividend yield",
    avgVol: "Avg. volume (3M)",
    beta: "Beta",
    nextEarnings: "Next earnings",
    tradesBy: (who: string) => `${who}: trades in this stock`,
    tradesNote: "Each shaded quarter is one 13F report: green bought, red sold (the day itself is not reported).",
    kinds: { new: "New position", add: "Added", reduce: "Reduced", sold: "Sold out", split: "Split" } as Record<Change["kind"], string>,
  },
  bg: {
    open: "Пълен анализ",
    loading: "Зарежда цената…",
    error: "Тази акция не може да се зареди в момента.",
    marketCap: "Пазарна капитализация",
    pe: "P/E (12 мес.)",
    fwdPe: "Очакван P/E",
    range52: "52-седмичен диапазон",
    divYield: "Дивидентна доходност",
    avgVol: "Среден обем (3 мес.)",
    beta: "Бета",
    nextEarnings: "Следващ отчет",
    tradesBy: (who: string) => `${who}: сделки с тази акция`,
    tradesNote: "Всяко оцветено тримесечие е един 13F отчет: зелено купил, червено продал (денят на сделката не се отчита).",
    kinds: { new: "Нова позиция", add: "Добавил", reduce: "Намалил", sold: "Продал изцяло", split: "Разделяне" } as Record<Change["kind"], string>,
  },
} as const;

/** Someone's trades to mark on the chart: where to load them and whose they are. */
export type QuickViewTrades = { url: string; who: string };

/** Opens the quick window for a ticker from anywhere (e.g. a button that is not a link). */
const QuickViewContext = createContext<((symbol: string, trades?: QuickViewTrades) => void) | null>(null);

export function useStockQuickView() {
  return useContext(QuickViewContext);
}

/** Ticker in a stock-page link ("/stock/AAPL" → "AAPL"), else null. */
export function quickViewSymbolFromHref(href: string, origin: string): string | null {
  try {
    const url = new URL(href, origin);
    if (url.origin !== origin) return null;
    const m = /^\/stock\/([^/]+)\/?$/.exec(url.pathname);
    if (!m) return null;
    const sym = decodeURIComponent(m[1]!).trim().toUpperCase();
    return /^[A-Z0-9.\-^=]{1,15}$/.test(sym) ? sym : null;
  } catch {
    return null;
  }
}

/**
 * Clicking a stock anywhere in the app (outside the Stock analysis tab) opens a small window with
 * the price chart and key figures instead of leaving the page; "Full analysis" goes to the stock
 * page. Ctrl/Cmd/middle click and links marked data-full-page keep normal navigation.
 */
export function StockQuickViewProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [symbol, setSymbol] = useState<string | null>(null);
  const [trades, setTrades] = useState<QuickViewTrades | null>(null);

  const open = useCallback((sym: string, withTrades?: QuickViewTrades) => {
    track("quickview.open", { symbol: sym });
    setTrades(withTrades ?? null);
    setSymbol(sym);
  }, []);

  useEffect(() => {
    // On the Stock analysis tab the full page is the point, so links keep navigating there.
    if (pathname === "/stock" || pathname.startsWith("/stock/")) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.closest("[data-full-page]")) return;
      const sym = quickViewSymbolFromHref(a.getAttribute("href") ?? "", window.location.origin);
      if (!sym) return;
      // Capture phase on the document runs before Next's Link handler, which skips prevented clicks.
      e.preventDefault();
      open(sym);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname, open]);

  return (
    <QuickViewContext.Provider value={open}>
      {children}
      <Dialog open={symbol != null} onOpenChange={(o) => !o && setSymbol(null)}>
        {symbol ? (
          <DialogContent className="w-[min(52rem,96vw)] gap-0 p-0 sm:p-0" showClose>
            <QuickViewBody key={`${symbol}|${trades?.url ?? ""}`} symbol={symbol} trades={trades} onClose={() => setSymbol(null)} />
          </DialogContent>
        ) : null}
      </Dialog>
    </QuickViewContext.Provider>
  );
}

const cache = new Map<string, { at: number; data: QuickData }>();

function quarterName(end: string): string {
  return `Q${Math.ceil(Number(end.slice(5, 7)) / 3)} ${end.slice(0, 4)}`;
}

function QuickViewBody({ symbol, trades, onClose }: { symbol: string; trades: QuickViewTrades | null; onClose: () => void }) {
  const { locale } = useI18n();
  const c = TEXT[locale === "bg" ? "bg" : "en"];
  const [markers, setMarkers] = useState<TradeMarker[] | null>(trades ? null : []);

  useEffect(() => {
    if (!trades) return;
    let alive = true;
    fetch(trades.url)
      .then((r) => (r.ok ? (r.json() as Promise<{ trades: { period: string; change: Change }[] }>) : Promise.reject(new Error("trades"))))
      .then((j) => {
        if (!alive) return;
        setMarkers(
          j.trades.map(({ period, change }) => {
            const before = change.ps * (change.split ?? 1);
            const rel = before > 0 && change.s > 0 ? tradedShares(change) / before : null;
            const pct = rel == null ? "" : ` ${rel > 0 ? "+" : "−"}${Math.abs(rel * 100).toFixed(Math.abs(rel) < 0.1 ? 1 : 0)}%`;
            return {
              start: quarterStart(period),
              end: period,
              kind: tradedShares(change) > 0 ? "buy" : "sell",
              label: `${quarterName(period)} · ${c.kinds[change.kind]}${pct}`,
            } satisfies TradeMarker;
          }),
        );
      })
      .catch(() => alive && setMarkers([]));
    return () => {
      alive = false;
    };
  }, [trades, c.kinds]);
  // A stock opened a moment ago shows at once; older copies show while a fresh one loads.
  const [data, setData] = useState<QuickData | null>(() => cache.get(symbol)?.data ?? null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const hit = cache.get(symbol);
    if (hit && Date.now() - hit.at < 60_000) return;
    let cancelled = false;
    fetch(`/api/quick-view?symbol=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? (r.json() as Promise<QuickData>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (cancelled) return;
        cache.set(symbol, { at: Date.now(), data: d });
        setData(d);
      })
      .catch(() => {
        if (!cancelled && !cache.has(symbol)) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const stats = useMemo(() => {
    if (!data) return [];
    const inv = data.investor;
    const ccy = (inv.currency || "USD").trim().toUpperCase();
    // London prices stay in pence even where the currency is relabelled GBP.
    const pence = /^GB[PX]$/.test(ccy);
    const money = (v: number | null) => (v == null ? "—" : formatCurrency(v, pence ? "GBp" : ccy));
    const cap = (v: number | null) => {
      if (v == null || !(v > 0)) return "—";
      if (ccy === "USD") return formatCurrencyCompact(v);
      try {
        return new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: pence ? "GBP" : ccy,
          notation: "compact",
          maximumFractionDigits: 2,
        }).format(v);
      } catch {
        return "—";
      }
    };
    const ratio = (v: number | null) => (v == null || !Number.isFinite(v) || v <= 0 ? "—" : v.toFixed(1));
    const yieldDec = inv.dividendYield == null ? null : inv.dividendYield > 1 ? inv.dividendYield / 100 : inv.dividendYield;
    const earnings = data.quote.earningsDate
      ? new Date(`${data.quote.earningsDate.slice(0, 10)}T12:00:00Z`).toLocaleDateString(locale === "bg" ? "bg-BG" : "en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }) + (data.quote.earningsDateEstimated ? " ~" : "")
      : "—";
    return [
      { label: c.marketCap, value: cap(inv.marketCap) },
      { label: c.pe, value: ratio(inv.trailingPE) },
      { label: c.fwdPe, value: ratio(inv.forwardPE) },
      {
        label: c.range52,
        value: inv.fiftyTwoWeekLow != null && inv.fiftyTwoWeekHigh != null ? `${money(inv.fiftyTwoWeekLow)} – ${money(inv.fiftyTwoWeekHigh)}` : "—",
      },
      { label: c.divYield, value: yieldDec != null && yieldDec > 0 ? `${(yieldDec * 100).toFixed(2)}%` : "—" },
      { label: c.beta, value: inv.beta != null && Number.isFinite(inv.beta) ? inv.beta.toFixed(2) : "—" },
      { label: c.avgVol, value: inv.averageDailyVolume3Month != null ? formatVolume(inv.averageDailyVolume3Month) : "—" },
      { label: c.nextEarnings, value: earnings },
    ];
  }, [data, c, locale]);

  // The server answers an EU line of a US company (NVD.DE) with the US listing: name that one.
  const shown = data?.quote.symbol || symbol;

  return (
    <div className="flex max-h-[92vh] min-w-0 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-5 py-4 pr-12">
        <DialogTitle className="min-w-0 flex-1">
          <CompanyIdentity symbol={shown} name={data?.quote.name ?? null} size="sm" primaryLabel="name" />
        </DialogTitle>
        <div className="flex shrink-0 items-center gap-2 max-sm:shrink max-sm:flex-wrap">
          <WatchlistToggle symbol={shown} />
          <Link
            href={`/stock/${encodeURIComponent(shown)}`}
            data-full-page
            onClick={() => {
              track("quickview.full", { symbol });
              onClose();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 max-lg:min-h-[44px] text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {c.open}
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>

      {data ? (
        <div className="flex min-w-0 flex-col gap-4 p-3 sm:p-4">
          {markers ? <StockMetricChart data={data} markers={markers.length ? markers : undefined} /> : null}
          {trades && markers?.length ? (
            <div className="px-1">
              <p className="text-sm font-semibold">{c.tradesBy(trades.who)}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[...markers].reverse().map((m) => (
                  <span
                    key={m.start}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
                      m.kind === "buy" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400" : "border-red-500/40 bg-red-500/10 text-red-400",
                    )}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{c.tradesNote}</p>
            </div>
          ) : null}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-1 pb-2 text-sm sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="mt-0.5 truncate font-medium tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <div className={cn("flex h-72 items-center justify-center gap-2 text-sm", error ? "text-red-400" : "text-muted-foreground")}>
          {error ? (
            c.error
          ) : (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {c.loading}
            </>
          )}
        </div>
      )}
    </div>
  );
}
