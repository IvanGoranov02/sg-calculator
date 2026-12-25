import { fetchStockBundleFromEdgar } from "@/lib/edgar/client";
import { fetchStockBundleFromFmp, fmpApiKey } from "@/lib/fmp/client";
import { addAiHistory } from "@/lib/geminiNewCompany";
import { fillBundleGapsFromGemini } from "@/lib/geminiBundleGapFill";
import {
  backfillQuarterlyHistoryFromGemini,
  quarterlyHistoryIsThin,
} from "@/lib/geminiQuarterlyBackfill";
import { withRetry, withTimeout, withTimeoutFallback } from "@/lib/asyncTimeout";
import { prisma } from "@/lib/prisma";
import { isTransientPrismaError } from "@/lib/prismaPool";
import type { StockAnalysisLoadProgress } from "@/lib/stockLoadProgress";
import {
  INVALID_TICKER_SYMBOL_MESSAGE,
  isValidStockSymbolInput,
  normalizeStockSymbol,
} from "@/lib/stockSymbol";
import { appendCalendarAnnualFromQuarterly } from "@/lib/annualFromQuarterlyBackfill";
import { payloadToEditableBundle } from "@/lib/adminCacheApi";
import {
  applyAdminOverlay,
  buildCachePayload,
  CACHE_SCHEMA_VERSION,
  cacheIsFresh,
  earningsReportDue,
  gapFillIsDue,
  hasAiNumbers,
  markFundamentalsSource,
  markGapFillAttempt,
  readAdminEditedAt,
  readAdminOverlay,
  readFundamentalsSource,
  type BuildCachePayloadOptions,
  type CachePayload,
  type FundamentalsSource,
} from "@/lib/stockCache";
import { sanitizeBundleDilutedShares } from "@/lib/shareCountSanity";
import { keepSavedHistory } from "@/lib/keepSavedHistory";
import { trimBundleToFundamentalsWindow } from "@/lib/fundamentalsHistoryLimits";
import type { StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import {
  applyYahooFundamentalsToBundle,
  fetchYahooFundamentalsPayload,
  type YahooFundamentalsPayload,
  type YahooMergeMode,
} from "@/lib/yahooFundamentalsMerge";
import {
  enrichBundleWithYahooPrices,
  reconcileFundamentalsCurrency,
} from "@/lib/yahooStockPriceHistory";
import { debugLog } from "@/lib/serverDebug";
import { overlayStoreOnBundle } from "@/lib/verified/periods";
import { ensureStored, loadFromStore, type StoreLoad } from "@/lib/verified/service";
import { after } from "next/server";

export type { StockAnalysisLoadProgress } from "@/lib/stockLoadProgress";

export type StockAnalysisResult = {
  bundle: StockAnalysisBundle | null;
  error: string | null;
};

export type LoadStockOptions = {
  forceRefresh?: boolean;
  /** Only the admin refresh endpoint may discard admin-edited payloads. */
  overwriteAdminEdits?: boolean;
};

export type LoadStockAnalysisOptions = LoadStockOptions & {
  onProgress?: (e: StockAnalysisLoadProgress) => void;
  /**
   * Called (at most once) with a complete bundle built only from what is already in the
   * database: stored statements plus the last saved price snapshot. Lets the page paint
   * at once while live prices are still being fetched; the final result replaces it.
   */
  onPartial?: (bundle: StockAnalysisBundle) => void;
};

type EnrichOptions = {
  onProgress?: (e: StockAnalysisLoadProgress) => void;
  runGapFill?: boolean;
  /** "fill-gaps" for EDGAR-sourced bundles (as-reported data wins over Yahoo). */
  mergeMode?: YahooMergeMode;
};

const PRISMA_CACHE_TIMEOUT_MS = 8_000;
const PRISMA_CACHE_ATTEMPTS = 2;
const YAHOO_STEP_TIMEOUT_MS = 20_000;
const GEMINI_GAP_FILL_BUDGET_MS = 22_000;

/** Run after the response when inside a request; plain fire-and-forget elsewhere (scripts/tests). */
function scheduleAfterResponse(work: () => Promise<void>): void {
  try {
    after(work);
  } catch {
    void work();
  }
}

function logLoadStep(sym: string, step: string, startedAt: number, extra?: string): void {
  const ms = Date.now() - startedAt;
  debugLog(`[stock-load] ${sym} ${step} ${ms}ms${extra ? ` ${extra}` : ""}`);
}

async function readStockCache(sym: string): Promise<{ payload: unknown; updatedAt: Date } | null> {
  try {
    return await withRetry(
      () =>
        prisma.stockAnalysisCache.findUnique({
          where: { symbol: sym },
          select: { payload: true, updatedAt: true },
        }),
      {
        attempts: PRISMA_CACHE_ATTEMPTS,
        timeoutMs: PRISMA_CACHE_TIMEOUT_MS,
        label: `cache read ${sym}`,
        retryIf: isTransientPrismaError,
        delayMs: 150,
      },
    );
  } catch (e) {
    console.warn(
      `[stock-load] ${sym} cache read failed:`,
      e instanceof Error ? e.message : e,
    );
    return null;
  }
}

async function enrichFundamentalsPipeline(
  bundle: StockAnalysisBundle,
  sym: string,
  yahooPayload: YahooFundamentalsPayload | null | undefined,
  { onProgress, runGapFill = true, mergeMode = "prefer-yahoo" }: EnrichOptions,
): Promise<void> {
  onProgress?.({ kind: "yahoo_fundamentals" });
  const y0 = Date.now();
  const payload =
    yahooPayload !== undefined
      ? yahooPayload
      : await withTimeoutFallback(
          fetchYahooFundamentalsPayload(sym),
          YAHOO_STEP_TIMEOUT_MS,
          `yahoo fundamentals ${sym}`,
          null,
        );
  if (payload) applyYahooFundamentalsToBundle(bundle, payload, mergeMode);
  logLoadStep(sym, "yahoo_fundamentals", y0, payload ? "ok" : "skip");
  sanitizeBundleDilutedShares(bundle);
  appendCalendarAnnualFromQuarterly(bundle);
  trimBundleToFundamentalsWindow(bundle);
  if (runGapFill) {
    onProgress?.({ kind: "gemini_gap_fill" });
    const g0 = Date.now();
    try {
      await withTimeout(
        (async () => {
          if (mergeMode === "fill-gaps" && quarterlyHistoryIsThin(bundle)) {
            await backfillQuarterlyHistoryFromGemini(bundle);
            trimBundleToFundamentalsWindow(bundle);
          }
          await fillBundleGapsFromGemini(bundle);
        })(),
        GEMINI_GAP_FILL_BUDGET_MS,
        `gemini gap-fill ${sym}`,
      );
    } catch (e) {
      console.warn(
        `[stock-load] ${sym} gap-fill skipped:`,
        e instanceof Error ? e.message : e,
      );
    }
    logLoadStep(sym, "gemini_gap_fill", g0);
    markGapFillAttempt(bundle);
  }
  sanitizeBundleDilutedShares(bundle);
}

/** True when a stored payload can be shown as-is (has a price, and needs no FX rescale). */
function snapshotIsDisplayable(p: CachePayload | null): p is CachePayload {
  if (!p || !(p.quote?.price > 0) || !Array.isArray(p.historical) || p.historical.length === 0) return false;
  const fin = (p as { __financialCurrency?: string }).__financialCurrency;
  return !fin || fin.toUpperCase() === (p.investor?.currency ?? "").toUpperCase();
}

async function persistStockCache(
  sym: string,
  bundle: StockAnalysisBundle,
  opts?: BuildCachePayloadOptions,
): Promise<void> {
  await writeStockCache(sym, buildCachePayload(bundle, opts));
}

async function writeStockCache(sym: string, plain: object): Promise<void> {
  const t0 = Date.now();
  try {
    await withRetry(
      () =>
        prisma.stockAnalysisCache.upsert({
          where: { symbol: sym },
          create: { symbol: sym, payload: plain },
          update: { payload: plain },
        }),
      {
        attempts: PRISMA_CACHE_ATTEMPTS,
        timeoutMs: PRISMA_CACHE_TIMEOUT_MS,
        label: `cache write ${sym}`,
        retryIf: isTransientPrismaError,
        delayMs: 150,
      },
    );
    logLoadStep(sym, "cache_write", t0);
  } catch (e) {
    console.warn(
      `[stock-load] ${sym} cache write skipped:`,
      e instanceof Error ? e.message : e,
    );
  }
}

/**
 * Fresh fundamentals: FMP (pre-normalized, when FMP_API_KEY is set) → SEC EDGAR
 * (as-reported) → Yahoo only, plus AI for the older history of a new company. Then Yahoo
 * merge + gap-fill; curated
 * sources are authoritative over Yahoo (fill-gaps mode).
 */
async function fetchFreshFundamentals(
  sym: string,
  opts: LoadStockAnalysisOptions | undefined,
  saved: CachePayload | null,
): Promise<{ bundle: StockAnalysisBundle; source: FundamentalsSource; degraded?: boolean }> {
  const yahooPromise = withTimeoutFallback(
    fetchYahooFundamentalsPayload(sym),
    YAHOO_STEP_TIMEOUT_MS,
    `yahoo fundamentals ${sym}`,
    null,
  );
  let source: FundamentalsSource = "gemini";
  let bundle: StockAnalysisBundle | null = null;

  if (fmpApiKey()) {
    opts?.onProgress?.({ kind: "fmp" });
    const t0 = Date.now();
    bundle = await fetchStockBundleFromFmp(sym);
    logLoadStep(sym, "fmp", t0, bundle ? "ok" : "empty");
    if (bundle) source = "fmp";
    else console.warn(`[fundamentals] ${sym}: FMP key set but no usable data — falling back`);
  }
  if (!bundle) {
    opts?.onProgress?.({ kind: "edgar" });
    const t0 = Date.now();
    bundle = await fetchStockBundleFromEdgar(sym);
    logLoadStep(sym, "edgar", t0, bundle ? "ok" : "empty");
    if (bundle) source = "edgar";
  }
  let degraded = false;
  if (!bundle) {
    // No filings anywhere (mostly companies outside the US): price, chart and Yahoo's reports.
    bundle = liveMarketOnlyBundle(sym);
    degraded = true;
  }
  debugLog(`[fundamentals] ${sym}: source=${source}`);
  await enrichFundamentalsPipeline(bundle, sym, await yahooPromise, {
    onProgress: opts?.onProgress,
    mergeMode: source === "gemini" ? "prefer-yahoo" : "fill-gaps",
  });
  if (degraded) {
    await withTimeoutFallback(
      enrichBundleWithYahooPrices(bundle),
      YAHOO_STEP_TIMEOUT_MS,
      `yahoo prices ${sym}`,
      undefined,
    );
    if (!(bundle.quote.price > 0)) throw new Error(`Ticker "${sym}" was not found.`);
    // Asked once per new company; the answer is saved with it.
    const isNew = !saved || (saved.__marketOnly && !saved.__aiHistory);
    if (isNew) {
      const ai = await addAiHistory(bundle, sym, (step) => opts?.onProgress?.({ kind: "gemini", step, total: 3 }));
      if (ai) (bundle as CachePayload).__aiHistory = ai;
    } else if (saved.__aiHistory === "none") {
      (bundle as CachePayload).__aiHistory = "none";
    }
    return { bundle, source, degraded: true };
  }
  markFundamentalsSource(bundle, source);
  return { bundle, source };
}

/** Empty statements; quote/history/metrics get filled from Yahoo. */
function liveMarketOnlyBundle(sym: string): StockAnalysisBundle {
  const investor = {} as StockAnalysisBundle["investor"];
  investor.currency = "USD";
  return {
    quote: { symbol: sym, name: sym, price: 0, change: 0, changesPercentage: 0 },
    income: [],
    cashFlow: [],
    balanceSheet: [],
    historical: [],
    investor,
    incomeQuarterly: [],
    cashFlowQuarterly: [],
    balanceSheetQuarterly: [],
    dividendQuarterly: [],
  };
}

/** Add what the saved report has and the new fetch lacks, so a re-fetch never shows less. */
function keepFromSaved(bundle: StockAnalysisBundle, saved: CachePayload | null, degraded = false): boolean {
  if (!saved || (saved.__cacheVersion ?? 0) < CACHE_SCHEMA_VERSION) return false;
  const source = readFundamentalsSource(saved);
  const kept = keepSavedHistory(bundle, saved, { savedWins: degraded && source !== "gemini" });
  // Saved filings stay authoritative over Yahoo on later views.
  if (kept && degraded && saved.__fundamentalsSource) markFundamentalsSource(bundle, source);
  const fresh = bundle as CachePayload;
  if (kept && !fresh.__aiHistory) fresh.__aiHistory = hasAiNumbers(saved) ? "used" : saved.__aiHistory;
  return kept;
}

async function refreshLivePrices(bundle: StockAnalysisBundle, sym: string): Promise<void> {
  const t0 = Date.now();
  await withTimeoutFallback(
    enrichBundleWithYahooPrices(bundle),
    YAHOO_STEP_TIMEOUT_MS,
    `yahoo prices ${sym}`,
    undefined,
  );
  logLoadStep(sym, "yahoo_prices", t0);
}

/**
 * Stock analysis: validate ticker → **DB first** (fresh up to 30 days) → on miss/stale:
 * SEC EDGAR (as-reported, free) or Yahoo only (AI for older periods, once) → Yahoo merge
 * (fill-gaps for EDGAR, prefer-Yahoo for Gemini) → gap-fill → Yahoo prices → cache upsert.
 */
export async function loadStockAnalysis(
  symbol: string,
  opts?: LoadStockAnalysisOptions,
): Promise<StockAnalysisResult> {
  const raw = symbol.trim();
  if (!isValidStockSymbolInput(raw)) {
    return { bundle: null, error: INVALID_TICKER_SYMBOL_MESSAGE };
  }
  const sym = normalizeStockSymbol(raw);
  const loadStarted = Date.now();
  opts?.onProgress?.({ kind: "start" });

  try {
    const tCache = Date.now();
    const row = await readStockCache(sym);
    logLoadStep(sym, "cache_read", tCache, row ? "hit" : "miss");
    const cachedPayload = row ? (row.payload as CachePayload) : null;
    const adminEditedAt = readAdminEditedAt(cachedPayload);

    if (cachedPayload && adminEditedAt && !opts?.overwriteAdminEdits) {
      // Admin-curated report. Curated values win forever via the overlay. We only
      // re-fetch fundamentals when a new earnings report is known to have dropped
      // (earningsReportDue); otherwise just refresh live prices. Either way the admin
      // overlay is re-applied last, so curated fields are never overwritten.
      opts?.onProgress?.({ kind: "cache_hit" });
      // Migration: rows curated before overlays existed reconstruct it from the bundle.
      const overlay = readAdminOverlay(cachedPayload) ?? payloadToEditableBundle(cachedPayload);
      const due = !opts?.forceRefresh ? earningsReportDue(cachedPayload) : true;

      let working: StockAnalysisBundle;
      let lastFullFetchAt = cachedPayload.__lastFullFetchAt ?? adminEditedAt;
      if (due && overlay) {
        const fresh = await fetchFreshFundamentals(sym, opts, cachedPayload);
        working = fresh.bundle;
        keepFromSaved(working, cachedPayload, fresh.degraded);
        lastFullFetchAt = new Date().toISOString();
      } else {
        working = cachedPayload as StockAnalysisBundle;
      }

      opts?.onProgress?.({ kind: "yahoo_prices" });
      await refreshLivePrices(working, sym);
      if (overlay) applyAdminOverlay(working, overlay);
      await persistStockCache(sym, working, {
        adminEditedAt,
        adminOverlay: overlay ?? undefined,
        lastFullFetchAt,
      });
      logLoadStep(sym, "total", loadStarted);
      return { bundle: working, error: null };
    }

    // Permanent store first: periods taken from filings / the second source, stored once and
    // never re-fetched on a view (no AI). With enough stored history the page is served from
    // the store alone and only live prices are added; with a shorter history the stored
    // periods are laid over the regular pipeline's result further down.
    let store: StoreLoad | null = null;
    let storeAnswered = false;
    if (!opts?.overwriteAdminEdits) {
      const tStore = Date.now();
      store = await withTimeoutFallback(
        loadFromStore(sym, { schedule: scheduleAfterResponse, checkNow: opts?.forceRefresh }).then((r) => {
          storeAnswered = true;
          return r;
        }),
        opts?.forceRefresh ? 45_000 : 20_000,
        `store ${sym}`,
        null,
      ).catch((e) => {
        console.warn(`[stock-load] ${sym} store skipped:`, e instanceof Error ? e.message : e);
        return null;
      });
      logLoadStep(sym, "store_read", tStore, store ? store.meta.mode : "miss");
      if (store?.bundle) {
        const { bundle, meta } = store;
        opts?.onProgress?.({ kind: "cache_hit" });
        markFundamentalsSource(bundle, "edgar");
        (bundle as CachePayload).__store = meta;
        // Paint immediately: verified statements + the last saved price snapshot.
        if (opts?.onPartial && snapshotIsDisplayable(cachedPayload) && bundle.investor.currency === "USD") {
          opts.onPartial({
            ...bundle,
            quote: cachedPayload.quote,
            investor: cachedPayload.investor,
            historical: cachedPayload.historical ?? [],
            intraday: cachedPayload.intraday,
            eurPerUsd: cachedPayload.eurPerUsd,
            dividendQuarterly: cachedPayload.dividendQuarterly?.length ? cachedPayload.dividendQuarterly : bundle.dividendQuarterly,
          });
        }
        opts?.onProgress?.({ kind: "yahoo_prices" });
        await refreshLivePrices(bundle, sym);
        // Save the price snapshot for the next visitor's instant paint. Copied now (native
        // currency, before the display-only FX rescale), written after the response.
        if (bundle.quote.price > 0) {
          const plain = buildCachePayload(bundle, { lastFullFetchAt: new Date().toISOString() });
          scheduleAfterResponse(() => writeStockCache(sym, plain));
        }
        await withTimeoutFallback(reconcileFundamentalsCurrency(bundle), 8_000, `fx reconcile ${sym}`, undefined);
        logLoadStep(sym, "total", loadStarted, "store");
        return { bundle, error: null };
      }
    }
    /** Stored periods win over whatever the regular pipeline produced for the same periods. */
    const applyStore = (bundle: StockAnalysisBundle) => {
      if (!store) return;
      overlayStoreOnBundle(bundle, store.statements);
      sanitizeBundleDilutedShares(bundle);
      trimBundleToFundamentalsWindow(bundle);
      (bundle as CachePayload).__store = store.meta;
      if (store.segments) bundle.segments = store.segments;
    };
    /** A real company the store does not know yet: store it after the response, for next time. */
    const storeForNextTime = () => {
      if (storeAnswered && !store) {
        scheduleAfterResponse(() =>
          ensureStored(sym).catch((e) => console.warn(`[stock-load] ${sym} store build failed:`, e instanceof Error ? e.message : e)),
        );
      }
    };

    if (!opts?.forceRefresh) {
      // Serve cache while fresh, UNLESS a new earnings report has dropped since the
      // last full fetch — then fall through and re-fetch from source.
      if (
        row &&
        cachedPayload &&
        cacheIsFresh(cachedPayload, row.updatedAt) &&
        !earningsReportDue(cachedPayload)
      ) {
        const bundle = cachedPayload as StockAnalysisBundle;
        opts?.onProgress?.({ kind: "cache_hit" });
        if (opts?.onPartial && snapshotIsDisplayable(cachedPayload)) opts.onPartial(bundle);
        const yahooPromise = withTimeoutFallback(
          fetchYahooFundamentalsPayload(sym),
          YAHOO_STEP_TIMEOUT_MS,
          `yahoo fundamentals ${sym}`,
          null,
        );
        await enrichFundamentalsPipeline(bundle, sym, await yahooPromise, {
          onProgress: opts?.onProgress,
          runGapFill: gapFillIsDue(cachedPayload),
          mergeMode: readFundamentalsSource(cachedPayload) === "gemini" ? "prefer-yahoo" : "fill-gaps",
        });
        applyStore(bundle);
        opts?.onProgress?.({ kind: "yahoo_prices" });
        await refreshLivePrices(bundle, sym);
        await persistStockCache(sym, bundle, {
          lastFullFetchAt: cachedPayload.__lastFullFetchAt ?? undefined,
        });
        // Persisted in native currency; convert to the quote currency for display.
        await withTimeoutFallback(
          reconcileFundamentalsCurrency(bundle),
          8_000,
          `fx reconcile ${sym}`,
          undefined,
        );
        storeForNextTime();
        logLoadStep(sym, "total", loadStarted);
        return { bundle, error: null };
      }
    }

    const { bundle, degraded } = await fetchFreshFundamentals(sym, opts, cachedPayload);
    const kept = !opts?.overwriteAdminEdits && keepFromSaved(bundle, cachedPayload, degraded);
    if (!degraded) applyStore(bundle);
    opts?.onProgress?.({ kind: "yahoo_prices" });
    await refreshLivePrices(bundle, sym);
    // Without filings, look again after a day. Saved filings were merged in above; if they could
    // not be merged, leave the saved row alone.
    if (degraded) (bundle as CachePayload).__marketOnly = true;
    if (!degraded || !cachedPayload || cachedPayload.__marketOnly || kept) {
      await persistStockCache(sym, bundle, { lastFullFetchAt: new Date().toISOString() });
    }
    if (!degraded) storeForNextTime();
    await withTimeoutFallback(
      reconcileFundamentalsCurrency(bundle),
      8_000,
      `fx reconcile ${sym}`,
      undefined,
    );
    logLoadStep(sym, "total", loadStarted);
    return { bundle, error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not load stock data.";
    logLoadStep(sym, "error", loadStarted, message.slice(0, 120));
    return { bundle: null, error: message };
  }
}
