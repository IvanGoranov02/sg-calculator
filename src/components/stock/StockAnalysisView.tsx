"use client";

import { AnnualFundamentalsSection } from "@/components/stock/AnnualFundamentalsSection";
import { DividendChartsSection } from "@/components/stock/DividendChartsSection";
import { FundamentalsChartsSection } from "@/components/stock/FundamentalsChartsSection";
import { InvestorMetricsSection } from "@/components/stock/InvestorMetricsSection";
import { SegmentsSection } from "@/components/stock/SegmentsSection";
import { StockLiveHeader } from "@/components/stock/StockLiveHeader";
import { StockLoadProgressBar } from "@/components/stock/StockLoadProgressBar";
import { StockMetricChart } from "@/components/stock/StockMetricChart";
import { StockNewsSection } from "@/components/stock/StockNewsSection";
import { ValuationVerdictSection } from "@/components/stock/ValuationVerdictSection";
import type { StockAnalysisPageLoadProgress } from "@/lib/stockLoadProgress";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { translateStockError } from "@/lib/i18n/messages";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { StockAnalysisPeriodProvider } from "@/lib/stockAnalysisPeriod";
import { useFullHistory } from "@/lib/useFullHistory";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import { AiDataBadge, VerifiedDataBadge } from "@/components/stock/VerifiedDataBadge";
import { DataFreshness } from "@/components/layout/DataFreshness";
import { useSession } from "next-auth/react";

type StockAnalysisViewProps = {
  ticker: string;
  bundle: StockAnalysisBundle | null;
  error: string | null;
  loading?: boolean;
  loadProgress?: StockAnalysisPageLoadProgress | null;
  /** When live prices last arrived (ms); shown as "updated … ago". */
  pricesAt?: number | null;
  onForceRefresh?: () => void;
  onRetry?: () => void;
};

export function StockAnalysisView({
  ticker,
  bundle,
  error,
  loading = false,
  loadProgress = null,
  pricesAt = null,
  onForceRefresh,
  onRetry,
}: StockAnalysisViewProps) {
  const { t } = useI18n();
  // Where the numbers came from and how fresh the prices are is for checking the data, not for customers.
  const isAdmin = Boolean(useSession().data?.user?.isAdmin);
  const symbol = ticker.trim().toUpperCase();
  const errorText = error ? translateStockError(t, error) : null;

  if (loading && !bundle) {
    return (
      <div className="mx-auto flex min-w-0 max-w-[1800px] flex-col gap-8">
        {loadProgress ? (
          <div className="rounded-xl border border-emerald-500/20 bg-card p-4 shadow-inner shadow-sm">
            <StockLoadProgressBar
              event={loadProgress.event}
              percent={loadProgress.percent}
              connecting={loadProgress.connecting}
            />
          </div>
        ) : null}
        <div className="space-y-3 rounded-xl border border-border bg-card p-5 animate-pulse">
          <div className="h-8 w-2/3 rounded bg-muted" />
          <div className="h-4 w-1/3 rounded bg-muted" />
          <div className="mt-4 h-24 rounded-lg bg-muted" />
        </div>
        <div className="h-12 w-40 rounded-lg bg-muted animate-pulse" />
        <div className="h-72 rounded-xl border border-border/60 bg-card/80 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-56 rounded-xl border border-border/60 bg-card/60 animate-pulse" />
          ))}
        </div>
        {!loadProgress ? (
          <p className="text-center text-sm text-muted-foreground">{t("stock.loadingSections")}</p>
        ) : null}
      </div>
    );
  }

  if (error && !bundle) {
    return (
      <Card className="max-w-lg border-red-500/20 bg-card">
        <CardHeader>
          <CardTitle>{t("stock.couldNotLoad", { symbol })}</CardTitle>
          <CardDescription className="text-red-300/90">{errorText}</CardDescription>
          {onRetry ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2 w-fit"
              onClick={onRetry}
              disabled={loading}
            >
              {loading ? t("stock.refreshing") : t("stock.tryAgain")}
            </Button>
          ) : null}
        </CardHeader>
      </Card>
    );
  }

  if (!bundle) {
    return (
      <Card className="max-w-lg border-border bg-card">
        <CardHeader>
          <CardTitle>{t("stock.noData")}</CardTitle>
          <CardDescription>{t("stock.searchValid")}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { quote, eurPerUsd } = bundle;
  // Foreign companies (20-F filers) have only the last few quarters in any free source; their
  // annual history is deep, so the page opens on years instead of a mostly empty quarterly view.
  const quarterCount = new Set(bundle.incomeQuarterly.filter((r) => r.revenue || r.netIncome).map((r) => r.date.slice(0, 7))).size;
  const yearCount = bundle.income.filter((r) => r.revenue || r.netIncome).length;
  const initialFreq = quarterCount < 8 && yearCount >= 3 ? "annual" : "quarterly";

  return (
    <StockAnalysisPeriodProvider key={symbol} initialFreq={initialFreq}>
      <div className="mx-auto flex min-w-0 max-w-[1800px] flex-col gap-8">
        {loading && loadProgress ? (
          <div className="rounded-xl border border-emerald-500/20 bg-card p-4 shadow-inner shadow-sm">
            <StockLoadProgressBar
              event={loadProgress.event}
              percent={loadProgress.percent}
              connecting={loadProgress.connecting}
            />
          </div>
        ) : null}
        <div className="flex flex-col gap-4">
          <StockLiveHeader
            quote={quote}
            eurPerUsd={eurPerUsd}
            onForceRefresh={onForceRefresh}
            refreshing={loading}
          />
          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <VerifiedDataBadge bundle={bundle} />
              <DataFreshness at={pricesAt} refreshing={loading} />
            </div>
          ) : null}
          <AiDataBadge bundle={bundle} />

          <StockMetricChart data={bundle} />
        </div>
        <HistorySections bundle={bundle} symbol={symbol} />
        <InvestorMetricsSection data={bundle.investor} />
        <StockNewsSection symbol={symbol} name={bundle.quote.name} />
      </div>
    </StockAnalysisPeriodProvider>
  );
}

/**
 * Charts and tables that follow the period choice, with every stored year added (asked once per
 * company); valuation and segments always read the page's data.
 */
function HistorySections({ bundle, symbol }: { bundle: StockAnalysisBundle; symbol: string }) {
  // Always with every stored year: the default view is all years, and the 10Y / 20Y growth
  // figures need them whatever range is chosen.
  const { bundle: withHistory } = useFullHistory(bundle, symbol, true);
  return (
    <>
      <FundamentalsChartsSection data={withHistory} symbol={symbol} />
      <SegmentsSection data={bundle} />
      <DividendChartsSection data={withHistory} />

      {/* Valuation sits after the charts and before the reference tables. */}
      <ValuationVerdictSection data={bundle} />

      <AnnualFundamentalsSection data={withHistory} />
    </>
  );
}
