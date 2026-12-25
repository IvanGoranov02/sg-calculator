/**
 * Server-only: build a full {@link StockAnalysisBundle} from Gemini JSON (no Yahoo/SEC).
 * Data is illustrative — users must verify against filings.
 */

import { defaultGeminiModel, getGeminiNewCompanyKey } from "@/lib/geminiClient";
import {
  FUNDAMENTALS_HISTORY_YEARS,
  FUNDAMENTALS_MAX_QUARTERS,
} from "@/lib/fundamentalsHistoryLimits";
import { alignAnnualToIncome, alignQuarterlyToIncome } from "@/lib/quarterlyAlign";
import {
  sortQuarterlyByDateAsc,
  type BalanceSheetAnnual,
  type BalanceSheetQuarter,
  type CashFlowAnnual,
  type CashFlowQuarter,
  type DividendQuarterlyPoint,
  type HistoricalEodBar,
  type IncomeStatementAnnual,
  type IncomeStatementQuarter,
  type InvestorMetrics,
  type StockAnalysisBundle,
  type StockQuote,
} from "@/lib/stockAnalysisTypes";
import { debugLog } from "@/lib/serverDebug";

function sortAnnualByFy<T extends { fiscalYear: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(a.fiscalYear) - Number(b.fiscalYear));
}

function parseJsonFromGemini(text: string): unknown {
  const t = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/m.exec(t);
  const raw = fence ? fence[1].trim() : t;
  try {
    return JSON.parse(raw);
  } catch {
    const extracted = extractFirstJsonObject(raw) ?? repairTruncatedJsonObject(raw);
    if (!extracted) throw new Error("Gemini response did not contain a complete JSON object.");
    try {
      return JSON.parse(extracted);
    } catch {
      throw new Error("Gemini response did not contain a complete JSON object.");
    }
  }
}

/** Close unbalanced braces when the model hit maxOutputTokens mid-object. */
function repairTruncatedJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;

  let slice = text.slice(start).trimEnd();
  slice = slice.replace(/,\s*("[^"]*")?\s*:\s*("[^"]*)?$/, "");
  slice = slice.replace(/,\s*$/, "");

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = inString;
      continue;
    }
    if (ch === "\"") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    if (ch === "}") depth--;
  }

  if (depth <= 0) return slice;

  let repaired = slice;
  for (let i = 0; i < depth; i++) repaired += "}";
  try {
    JSON.parse(repaired);
    return repaired;
  } catch {
    return null;
  }
}

function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = inString;
      continue;
    }
    if (ch === "\"") {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  return null;
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function numOrUndef(v: unknown): number | undefined {
  if (v == null || v === "") return undefined;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function normalizeInvestor(raw: unknown): InvestorMetrics {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    currency: str(o.currency, "USD"),
    marketCap: numOrNull(o.marketCap),
    enterpriseValue: numOrNull(o.enterpriseValue),
    trailingPE: numOrNull(o.trailingPE),
    forwardPE: numOrNull(o.forwardPE),
    pegRatio: numOrNull(o.pegRatio),
    priceToSales: numOrNull(o.priceToSales),
    priceToBook: numOrNull(o.priceToBook),
    enterpriseToRevenue: numOrNull(o.enterpriseToRevenue),
    enterpriseToEbitda: numOrNull(o.enterpriseToEbitda),
    beta: numOrNull(o.beta),
    fiftyTwoWeekLow: numOrNull(o.fiftyTwoWeekLow),
    fiftyTwoWeekHigh: numOrNull(o.fiftyTwoWeekHigh),
    fiftyDayAverage: numOrNull(o.fiftyDayAverage),
    twoHundredDayAverage: numOrNull(o.twoHundredDayAverage),
    regularMarketVolume: numOrNull(o.regularMarketVolume),
    averageDailyVolume3Month: numOrNull(o.averageDailyVolume3Month),
    grossMargins: numOrNull(o.grossMargins),
    operatingMargins: numOrNull(o.operatingMargins),
    profitMargins: numOrNull(o.profitMargins),
    returnOnEquity: numOrNull(o.returnOnEquity),
    returnOnAssets: numOrNull(o.returnOnAssets),
    revenueGrowth: numOrNull(o.revenueGrowth),
    earningsGrowth: numOrNull(o.earningsGrowth),
    debtToEquity: numOrNull(o.debtToEquity),
    currentRatio: numOrNull(o.currentRatio),
    quickRatio: numOrNull(o.quickRatio),
    totalCash: numOrNull(o.totalCash),
    totalDebt: numOrNull(o.totalDebt),
    dividendRate: numOrNull(o.dividendRate),
    dividendYield: numOrNull(o.dividendYield),
    payoutRatio: numOrNull(o.payoutRatio),
    trailingEps: numOrNull(o.trailingEps),
    forwardEps: numOrNull(o.forwardEps),
    bookValue: numOrNull(o.bookValue),
    revenuePerShare: numOrNull(o.revenuePerShare),
    sharesOutstanding: numOrNull(o.sharesOutstanding),
    floatShares: numOrNull(o.floatShares),
    heldPercentInsiders: numOrNull(o.heldPercentInsiders),
    heldPercentInstitutions: numOrNull(o.heldPercentInstitutions),
    shortPercentOfFloat: numOrNull(o.shortPercentOfFloat),
    targetMeanPrice: numOrNull(o.targetMeanPrice),
    targetMedianPrice: numOrNull(o.targetMedianPrice),
    recommendationKey: o.recommendationKey != null ? String(o.recommendationKey) : null,
    numberOfAnalystOpinions: numOrNull(o.numberOfAnalystOpinions),
  };
}

function normalizeQuote(sym: string, raw: unknown): StockQuote {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!o) {
    return {
      symbol: sym.toUpperCase(),
      name: sym,
      price: 0,
      change: 0,
      changesPercentage: 0,
      earningsDate: null,
    };
  }
  return {
    symbol: str(o.symbol, sym).toUpperCase(),
    name: str(o.name, sym),
    price: num(o.price, 0),
    change: num(o.change, 0),
    changesPercentage: num(o.changesPercentage, 0),
    marketState: typeof o.marketState === "string" ? o.marketState : undefined,
    postMarketPrice: numOrNull(o.postMarketPrice),
    postMarketChange: numOrNull(o.postMarketChange),
    postMarketChangePercent: numOrNull(o.postMarketChangePercent),
    preMarketPrice: numOrNull(o.preMarketPrice),
    preMarketChange: numOrNull(o.preMarketChange),
    preMarketChangePercent: numOrNull(o.preMarketChangePercent),
    earningsDate: o.earningsDate != null ? String(o.earningsDate).slice(0, 10) : null,
  };
}

/* ---------- per-row normalizers (map Gemini's arbitrary names → our typed fields) ---------- */

function pick(o: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined) return o[k];
  return undefined;
}

function isoDate(v: unknown): string {
  if (typeof v === "string" && v.length >= 10) return v.slice(0, 10);
  return "";
}

function normalizeIncomeAnnual(sym: string, raw: unknown): IncomeStatementAnnual | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  const fy = str(pick(o, "fiscalYear", "fiscal_year", "year") as string, "");
  if (!date && !fy) return null;
  return {
    date: date || `${fy}-12-31`,
    symbol: str(o.symbol as string, sym),
    fiscalYear: fy || date.slice(0, 4),
    revenue: num(pick(o, "revenue", "totalRevenue", "total_revenue")),
    grossProfit: num(pick(o, "grossProfit", "gross_profit")),
    operatingExpenses: num(pick(o, "operatingExpenses", "operating_expenses", "operatingExpense", "opex")),
    netIncome: num(pick(o, "netIncome", "net_income", "netEarnings")),
    operatingIncome: numOrUndef(pick(o, "operatingIncome", "operating_income", "operatingProfit")),
    ebitda: numOrUndef(pick(o, "ebitda", "EBITDA")),
    dilutedEps: numOrUndef(pick(o, "dilutedEps", "diluted_eps", "dilutedEPS", "eps", "earningsPerShare")),
    dilutedAverageShares: numOrUndef(pick(o, "dilutedAverageShares", "diluted_average_shares", "sharesOutstanding", "weightedAverageShares", "dilutedShares")),
  };
}

function normalizeCashFlowAnnual(sym: string, raw: unknown): CashFlowAnnual | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  const fy = str(pick(o, "fiscalYear", "fiscal_year", "year") as string, "");
  if (!date && !fy) return null;
  return {
    date: date || `${fy}-12-31`,
    symbol: str(o.symbol as string, sym),
    fiscalYear: fy || date.slice(0, 4),
    freeCashFlow: num(pick(o, "freeCashFlow", "free_cash_flow", "fcf", "FCF")),
    operatingCashFlow: numOrNull(pick(o, "operatingCashFlow", "operating_cash_flow", "cashFromOperations", "operatingCashflow")),
    capitalExpenditure: numOrNull(pick(o, "capitalExpenditure", "capital_expenditure", "capex", "capitalExpenditures")),
    investingCashFlow: numOrNull(pick(o, "investingCashFlow", "investing_cash_flow", "cashFromInvesting")),
    financingCashFlow: numOrNull(pick(o, "financingCashFlow", "financing_cash_flow", "cashFromFinancing")),
    dividendsPaid: numOrNull(pick(o, "dividendsPaid", "dividends_paid", "dividendPaid", "cashDividendsPaid")),
    stockRepurchase: numOrNull(pick(o, "stockRepurchase", "stock_repurchase", "shareRepurchase", "buybacks", "commonStockRepurchased")),
  };
}

function normalizeBalanceAnnual(sym: string, raw: unknown): BalanceSheetAnnual | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  const fy = str(pick(o, "fiscalYear", "fiscal_year", "year") as string, "");
  if (!date && !fy) return null;
  return {
    date: date || `${fy}-12-31`,
    symbol: str(o.symbol as string, sym),
    fiscalYear: fy || date.slice(0, 4),
    totalAssets: numOrNull(pick(o, "totalAssets", "total_assets")),
    totalDebt: numOrNull(pick(o, "totalDebt", "total_debt")),
    netDebt: numOrNull(pick(o, "netDebt", "net_debt")),
    stockholdersEquity: numOrNull(pick(o, "stockholdersEquity", "stockholders_equity", "shareholdersEquity", "shareholders_equity", "totalStockholdersEquity", "equity")),
    cashAndCashEquivalents: numOrNull(pick(o, "cashAndCashEquivalents", "cash_and_cash_equivalents", "cashAndEquivalents", "cash")),
    totalCurrentAssets: numOrNull(pick(o, "totalCurrentAssets", "total_current_assets", "currentAssets")),
    totalCurrentLiabilities: numOrNull(pick(o, "totalCurrentLiabilities", "total_current_liabilities", "currentLiabilities")),
    inventory: numOrNull(pick(o, "inventory", "inventories")),
    accountsReceivable: numOrNull(pick(o, "accountsReceivable", "accounts_receivable", "receivables")),
    goodwill: numOrNull(pick(o, "goodwill")),
    longTermDebt: numOrNull(pick(o, "longTermDebt", "long_term_debt", "longTermBorrowings")),
    capitalLeaseObligations: numOrNull(
      pick(o, "capitalLeaseObligations", "capital_lease_obligations", "capitalLease", "financeLeaseLiability"),
    ),
  };
}

function normalizeIncomeQuarter(sym: string, raw: unknown): IncomeStatementQuarter | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  if (!date) return null;
  return {
    date,
    symbol: str(o.symbol as string, sym),
    revenue: num(pick(o, "revenue", "totalRevenue", "total_revenue")),
    grossProfit: num(pick(o, "grossProfit", "gross_profit")),
    operatingExpenses: num(pick(o, "operatingExpenses", "operating_expenses", "operatingExpense", "opex")),
    netIncome: num(pick(o, "netIncome", "net_income", "netEarnings")),
    operatingIncome: numOrUndef(pick(o, "operatingIncome", "operating_income", "operatingProfit")),
    ebitda: numOrUndef(pick(o, "ebitda", "EBITDA")),
    dilutedEps: numOrUndef(pick(o, "dilutedEps", "diluted_eps", "dilutedEPS", "eps", "earningsPerShare")),
    dilutedAverageShares: numOrUndef(pick(o, "dilutedAverageShares", "diluted_average_shares", "sharesOutstanding", "weightedAverageShares", "dilutedShares")),
  };
}

function normalizeCashFlowQuarter(sym: string, raw: unknown): CashFlowQuarter | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  if (!date) return null;
  return {
    date,
    symbol: str(o.symbol as string, sym),
    freeCashFlow: num(pick(o, "freeCashFlow", "free_cash_flow", "fcf", "FCF")),
    operatingCashFlow: numOrNull(pick(o, "operatingCashFlow", "operating_cash_flow", "cashFromOperations", "operatingCashflow")),
    capitalExpenditure: numOrNull(pick(o, "capitalExpenditure", "capital_expenditure", "capex", "capitalExpenditures")),
    investingCashFlow: numOrNull(pick(o, "investingCashFlow", "investing_cash_flow", "cashFromInvesting")),
    financingCashFlow: numOrNull(pick(o, "financingCashFlow", "financing_cash_flow", "cashFromFinancing")),
    dividendsPaid: numOrNull(pick(o, "dividendsPaid", "dividends_paid", "dividendPaid", "cashDividendsPaid")),
    stockRepurchase: numOrNull(pick(o, "stockRepurchase", "stock_repurchase", "shareRepurchase", "buybacks", "commonStockRepurchased")),
  };
}

function normalizeBalanceQuarter(sym: string, raw: unknown): BalanceSheetQuarter | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  if (!date) return null;
  return {
    date,
    symbol: str(o.symbol as string, sym),
    totalAssets: numOrNull(pick(o, "totalAssets", "total_assets")),
    totalDebt: numOrNull(pick(o, "totalDebt", "total_debt")),
    netDebt: numOrNull(pick(o, "netDebt", "net_debt")),
    stockholdersEquity: numOrNull(pick(o, "stockholdersEquity", "stockholders_equity", "shareholdersEquity", "shareholders_equity", "totalStockholdersEquity", "equity")),
    cashAndCashEquivalents: numOrNull(pick(o, "cashAndCashEquivalents", "cash_and_cash_equivalents", "cashAndEquivalents", "cash")),
    totalCurrentAssets: numOrNull(pick(o, "totalCurrentAssets", "total_current_assets", "currentAssets")),
    totalCurrentLiabilities: numOrNull(pick(o, "totalCurrentLiabilities", "total_current_liabilities", "currentLiabilities")),
    inventory: numOrNull(pick(o, "inventory", "inventories")),
    accountsReceivable: numOrNull(pick(o, "accountsReceivable", "accounts_receivable", "receivables")),
    goodwill: numOrNull(pick(o, "goodwill")),
    longTermDebt: numOrNull(pick(o, "longTermDebt", "long_term_debt", "longTermBorrowings")),
    capitalLeaseObligations: numOrNull(
      pick(o, "capitalLeaseObligations", "capital_lease_obligations", "capitalLease", "financeLeaseLiability"),
    ),
  };
}

function normalizeDividendQuarter(raw: unknown): DividendQuarterlyPoint | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const date = isoDate(pick(o, "date", "periodEnd", "period"));
  if (!date) return null;
  return {
    date,
    dividendPerShare: numOrNull(pick(o, "dividendPerShare", "dividend_per_share", "dps", "dividend")),
  };
}

/** Turn Gemini JSON into a strict bundle; throws if unusable. */
export function normalizeGeminiStockBundleJson(sym: string, parsed: unknown): StockAnalysisBundle {
  if (!parsed || typeof parsed !== "object") throw new Error("Gemini returned non-object JSON.");
  const b = parsed as Record<string, unknown>;

  // Never use Gemini for OHLCV — it burns output tokens and can truncate fundamentals JSON.
  delete b.historical;
  delete b.intraday;

  const quote = normalizeQuote(sym, b.quote);
  const investor = normalizeInvestor(b.investor);
  const d = new Date().toISOString().slice(0, 10);
  const historical: HistoricalEodBar[] = [
    { date: d, close: quote.price > 0 ? quote.price : 1 },
  ];

  const rawIncome = Array.isArray(b.income) ? b.income : [];
  const rawCashFlow = Array.isArray(b.cashFlow) ? b.cashFlow : [];
  const rawBalanceSheet = Array.isArray(b.balanceSheet) ? b.balanceSheet : [];
  const rawIncomeQ = Array.isArray(b.incomeQuarterly) ? b.incomeQuarterly : [];
  const rawCfQ = Array.isArray(b.cashFlowQuarterly) ? b.cashFlowQuarterly : [];
  const rawBsQ = Array.isArray(b.balanceSheetQuarterly) ? b.balanceSheetQuarterly : [];
  const rawDivQ = Array.isArray(b.dividendQuarterly) ? b.dividendQuarterly : [];

  const income = rawIncome.map((r: unknown) => normalizeIncomeAnnual(sym, r)).filter(Boolean) as StockAnalysisBundle["income"];
  const cashFlow = rawCashFlow.map((r: unknown) => normalizeCashFlowAnnual(sym, r)).filter(Boolean) as StockAnalysisBundle["cashFlow"];
  const balanceSheet = rawBalanceSheet.map((r: unknown) => normalizeBalanceAnnual(sym, r)).filter(Boolean) as StockAnalysisBundle["balanceSheet"];
  const incomeQ = rawIncomeQ.map((r: unknown) => normalizeIncomeQuarter(sym, r)).filter(Boolean) as StockAnalysisBundle["incomeQuarterly"];
  const cfQ = rawCfQ.map((r: unknown) => normalizeCashFlowQuarter(sym, r)).filter(Boolean) as StockAnalysisBundle["cashFlowQuarterly"];
  const bsQ = rawBsQ.map((r: unknown) => normalizeBalanceQuarter(sym, r)).filter(Boolean) as StockAnalysisBundle["balanceSheetQuarterly"];
  const divQ = rawDivQ.map((r: unknown) => normalizeDividendQuarter(r)).filter(Boolean) as StockAnalysisBundle["dividendQuarterly"];

  if (income.length === 0) throw new Error("Gemini JSON missing annual income.");
  if (incomeQ.length < 1) {
    throw new Error("Gemini JSON needs at least one quarterly income row.");
  }

  const nonZeroRevCount = income.filter(r => r.revenue > 0).length;
  if (income.length >= 2 && nonZeroRevCount < Math.ceil(income.length * 0.3)) {
    throw new Error(`Data quality: only ${nonZeroRevCount}/${income.length} annual rows have revenue > 0.`);
  }

  const sortedIncome = sortAnnualByFy(income);
  const sortedCf = sortAnnualByFy(cashFlow);
  const sortedBs = sortAnnualByFy(balanceSheet);

  const alignedAnnual = alignAnnualToIncome(sym, sortedIncome, sortedCf, sortedBs);

  const sortedIncomeQ = sortQuarterlyByDateAsc(incomeQ);
  const aligned = alignQuarterlyToIncome(sym, sortedIncomeQ, sortQuarterlyByDateAsc(cfQ), sortQuarterlyByDateAsc(bsQ), sortQuarterlyByDateAsc(divQ));

  return {
    quote,
    investor,
    historical,
    intraday: undefined,
    income: sortedIncome,
    cashFlow: alignedAnnual.cashFlow,
    balanceSheet: alignedAnnual.balanceSheet,
    incomeQuarterly: sortedIncomeQ,
    cashFlowQuarterly: aligned.cashFlowQuarterly,
    balanceSheetQuarterly: aligned.balanceSheetQuarterly,
    dividendQuarterly: aligned.dividendQuarterly,
  };
}


const MAX_HISTORY_YEARS = FUNDAMENTALS_HISTORY_YEARS;
const MAX_QUARTERS = FUNDAMENTALS_MAX_QUARTERS;
/** Quarterly JSON is large; extra headroom reduces truncated responses (few bars in UI). */
const GEMINI_QUARTERLY_MAX_OUTPUT_TOKENS = 16_384;
const GEMINI_ANNUAL_MAX_OUTPUT_TOKENS = 16_384;
const GEMINI_JSON_MAX_RETRIES = 2;

/** Default per-call ceiling; actual timeout may be lower when a route budget applies. */
const GEMINI_DEFAULT_REQUEST_TIMEOUT_MS = 45_000;

/** Total wall-clock budget for the 3-part full bundle (fits inside stock-analysis maxDuration=120). */
export const GEMINI_FULL_BUNDLE_BUDGET_MS = 85_000;

const GEMINI_BUDGET_MIN_PART_MS = 8_000;

function perRequestTimeoutMs(): number {
  const raw = Number(process.env.GEMINI_STOCK_REQUEST_TIMEOUT_MS?.trim());
  if (Number.isFinite(raw) && raw >= 15_000) return Math.min(Math.floor(raw), 300_000);
  return GEMINI_DEFAULT_REQUEST_TIMEOUT_MS;
}

function timeoutForBudget(remainingMs: number): number {
  const cap = perRequestTimeoutMs();
  if (!Number.isFinite(remainingMs) || remainingMs <= GEMINI_BUDGET_MIN_PART_MS) {
    return Math.max(1_000, Math.floor(remainingMs));
  }
  return Math.min(cap, Math.floor(remainingMs));
}

export type CallGeminiJsonOptions = {
  timeoutMs?: number;
  maxRetries?: number;
};

type GeminiGenerateResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
};

async function callGeminiJsonOnce(
  apiKey: string,
  model: string,
  prompt: string,
  maxTokens: number,
  timeoutMs: number,
): Promise<{ parsed: unknown; finishReason: string | null }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature: 0.15,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network error";
    throw new Error(`Gemini request failed: ${msg}`);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 400)}`);
  }

  const raw = (await res.json()) as GeminiGenerateResponse;
  const candidate = raw?.candidates?.[0];
  const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("")?.trim() ?? "";
  if (!text) throw new Error("Empty Gemini response.");

  const finishReason = candidate?.finishReason ?? null;
  return { parsed: parseJsonFromGemini(text), finishReason };
}

/** Fire a Gemini request and return parsed JSON; retries on truncation with higher token budget. */
export async function callGeminiJson(
  apiKey: string,
  model: string,
  prompt: string,
  maxTokens: number,
  opts?: CallGeminiJsonOptions,
): Promise<unknown> {
  let tokens = maxTokens;
  let lastError: Error | null = null;
  const maxRetries = Math.max(1, opts?.maxRetries ?? GEMINI_JSON_MAX_RETRIES);
  const timeoutMs = opts?.timeoutMs ?? perRequestTimeoutMs();

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const { parsed, finishReason } = await callGeminiJsonOnce(
        apiKey,
        model,
        prompt,
        tokens,
        timeoutMs,
      );
      if (finishReason === "MAX_TOKENS") {
        throw new Error("Gemini response did not contain a complete JSON object.");
      }
      return parsed;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      const retryable =
        lastError.message.includes("complete JSON object") ||
        lastError.message.includes("Empty Gemini");
      if (!retryable || attempt >= maxRetries - 1) break;
      tokens = Math.min(Math.floor(tokens * 1.5), 65_536);
      console.warn(`[gemini] JSON parse/truncation — retry ${attempt + 2}/${maxRetries}, maxOutputTokens=${tokens}`);
    }
  }

  throw lastError ?? new Error("Gemini request failed.");
}

function utcTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildAnnualPrompt(sym: string): string {
  const today = utcTodayIso();
  const y = new Date().getUTCFullYear();
  const latestTypical = String(y - 1);
  const priorTypical = String(y - 2);

  return `You output ONE JSON object (no markdown, no code fences) for ticker ${sym}.

**CRITICAL: Do NOT include historical/intraday price data, and do NOT include an "investor" key** (valuation metrics come from Yahoo Finance).
All numeric values in reporting currency at company scale (actual dollars, not thousands).

**Calendar anchor (UTC): today is ${today}.** Use filing-accurate consolidated annual figures (10-K / annual report / 20-F / equivalent) as they exist in the real world today — **not** an internal knowledge cutoff. The ${MAX_HISTORY_YEARS} rows must be the ${MAX_HISTORY_YEARS} **most recently completed fiscal years** for ${sym} under **that company's own fiscal calendar**, **oldest first**, and the **last** row in each of "income", "cashFlow", and "balanceSheet" must be the **newest filed full-year period** (often FY${priorTypical} and/or FY${latestTypical} or later when already published). **Do not truncate the annual series at FY2023** (or any stale year) if newer annual filings exist.

Provide data for the last ${MAX_HISTORY_YEARS} fiscal years, oldest first.

{
  "quote": { "symbol": "${sym}", "name": "Full Company Name", "price": 123.45, "change": -1.2, "changesPercentage": -0.97 },

  "income": [
    { "date": "YYYY-MM-DD", "symbol": "${sym}", "fiscalYear": "YYYY",
      "revenue": N, "grossProfit": N, "operatingExpenses": N, "netIncome": N,
      "operatingIncome": N, "ebitda": N, "dilutedEps": N, "dilutedAverageShares": N }
  ],

  "cashFlow": [
    { "date": "YYYY-MM-DD", "symbol": "${sym}", "fiscalYear": "YYYY",
      "freeCashFlow": N, "operatingCashFlow": N, "capitalExpenditure": N,
      "investingCashFlow": N, "financingCashFlow": N, "dividendsPaid": N, "stockRepurchase": N }
  ],

  "balanceSheet": [
    { "date": "YYYY-MM-DD", "symbol": "${sym}", "fiscalYear": "YYYY",
      "totalAssets": N, "totalDebt": N, "netDebt": N, "stockholdersEquity": N,
      "cashAndCashEquivalents": N, "totalCurrentAssets": N, "totalCurrentLiabilities": N,
      "inventory": N, "accountsReceivable": N, "goodwill": N, "longTermDebt": N,
      "capitalLeaseObligations": N }
  ]
}

N = number or null. Dates ISO "YYYY-MM-DD" (fiscal period end).
Provide ${MAX_HISTORY_YEARS} years of annual data. Use 10-K figures.
Every field on every row — null when unavailable, never omit.
Accuracy over coverage: every value must match the publicly reported figure; when unsure, use null instead of estimating.`;
}

function buildQuarterlyIncomeCfPrompt(sym: string): string {
  const today = utcTodayIso();
  return [
    `You output ONE JSON object (no markdown, no code fences) with quarterly income + cash flow for ticker ${sym}.`,
    "",
    "**CRITICAL: No price data. Only quarterly income statements and cash flow statements.**",
    "All numeric values in reporting currency at company scale (actual dollars, not thousands).",
    "",
    `**Calendar anchor (UTC): today is ${today}.** Include the most recent filed quarters through the latest available 10-Q / quarterly report — do not stop at an outdated year if newer quarters are published.`,
    "",
    `**Row count (critical):** Each object in the arrays is one fiscal quarter (one bar or column in charts). For a normal listed company you MUST output up to ${MAX_QUARTERS} quarters (~${MAX_HISTORY_YEARS} years) whenever that many historical quarters exist in public filings — oldest first. Do not return only the last 4–8 quarters unless the issuer truly has no older quarterly data.`,
    "",
    `Provide up to ${MAX_QUARTERS} quarters (~${MAX_HISTORY_YEARS} years), oldest first:`,
    "",
    "{",
    '  "incomeQuarterly": [',
    `    { "date": "YYYY-MM-DD", "symbol": "${sym}",`,
    '      "revenue": N, "grossProfit": N, "operatingExpenses": N, "netIncome": N,',
    '      "operatingIncome": N, "ebitda": N, "dilutedEps": N, "dilutedAverageShares": N }',
    "  ],",
    "",
    '  "cashFlowQuarterly": [',
    `    { "date": "YYYY-MM-DD", "symbol": "${sym}",`,
    '      "freeCashFlow": N, "operatingCashFlow": N, "capitalExpenditure": N,',
    '      "investingCashFlow": N, "financingCashFlow": N, "dividendsPaid": N, "stockRepurchase": N }',
    "  ]",
    "}",
    "",
    'N = number or null. Dates ISO "YYYY-MM-DD" (quarter period end).',
    "Use 10-Q figures. Every field on every row — null when unavailable, never omit.",
    "Accuracy over coverage: a value must match the publicly reported figure; when unsure, use null instead of estimating.",
  ].join("\n");
}

function buildQuarterlyBsDivPrompt(sym: string): string {
  const today = utcTodayIso();
  return [
    `You output ONE JSON object (no markdown, no code fences) with quarterly balance sheet + dividends for ticker ${sym}.`,
    "",
    "**CRITICAL: No price data. Only quarterly balance sheet and dividend data.**",
    "All numeric values in reporting currency at company scale (actual dollars, not thousands).",
    "",
    `**Calendar anchor (UTC): today is ${today}.** Include the most recent filed quarters through the latest available reporting — do not stop at an outdated year if newer quarters are published.`,
    "",
    `**Row count (critical):** Provide one balance sheet row per quarter-end for up to ${MAX_QUARTERS} quarters when available. Use the same span and order (oldest first) as the income and cash flow quarterly series. The dividendQuarterly array must use the same quarter-end dates (null dividend when none).`,
    "",
    `Provide up to ${MAX_QUARTERS} quarters (~${MAX_HISTORY_YEARS} years), oldest first:`,
    "",
    "{",
    '  "balanceSheetQuarterly": [',
    `    { "date": "YYYY-MM-DD", "symbol": "${sym}",`,
    '      "totalAssets": N, "totalDebt": N, "netDebt": N, "stockholdersEquity": N,',
    '      "cashAndCashEquivalents": N, "totalCurrentAssets": N, "totalCurrentLiabilities": N,',
    '      "inventory": N, "accountsReceivable": N, "goodwill": N, "longTermDebt": N,',
    '      "capitalLeaseObligations": N }',
    "  ],",
    "",
    '  "dividendQuarterly": [',
    '    { "date": "YYYY-MM-DD", "dividendPerShare": N }',
    "  ]",
    "}",
    "",
    'N = number or null. Dates ISO "YYYY-MM-DD" (quarter period end).',
    "Use 10-Q figures. dividendPerShare = per-share dividend for that quarter, null if none.",
    "Every field on every row — null when unavailable, never omit.",
    "Accuracy over coverage: a value must match the publicly reported figure; when unsure, use null instead of estimating.",
  ].join("\n");
}

export type GeminiBundlePart = 1 | 2 | 3;

async function callGeminiJsonWithinBudget(
  apiKey: string,
  model: string,
  prompt: string,
  maxTokens: number,
  budget: { startedAt: number; budgetMs: number },
): Promise<unknown> {
  const remainingMs = budget.budgetMs - (Date.now() - budget.startedAt);
  if (remainingMs <= GEMINI_BUDGET_MIN_PART_MS) {
    throw new Error("Gemini full-bundle budget exceeded before request.");
  }
  const timeoutMs = timeoutForBudget(remainingMs);
  const maxRetries =
    remainingMs < perRequestTimeoutMs() + GEMINI_BUDGET_MIN_PART_MS ? 1 : GEMINI_JSON_MAX_RETRIES;
  return callGeminiJson(apiKey, model, prompt, maxTokens, { timeoutMs, maxRetries });
}

export type FetchStockBundleFromGeminiOptions = {
  onPartStart?: (part: GeminiBundlePart) => void;
  /** Wall-clock budget for all three Gemini parts (default {@link GEMINI_FULL_BUNDLE_BUDGET_MS}). */
  budgetMs?: number;
};

/**
 * Fetches stock data from Gemini in 3 sequential requests to avoid overwhelming the model:
 * 1) Quote + investor + annual statements (5 years)
 * 2) Quarterly income + cash flow (up to 20 quarters)
 * 3) Quarterly balance sheet + dividends (up to 20 quarters)
 */
export async function fetchStockBundleFromGemini(
  symbol: string,
  opts?: FetchStockBundleFromGeminiOptions,
): Promise<StockAnalysisBundle> {
  const apiKey = getGeminiNewCompanyKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set.");
  }

  const sym = symbol.trim().toUpperCase() || "AAPL";
  const model = defaultGeminiModel();
  const budgetMs = opts?.budgetMs ?? GEMINI_FULL_BUNDLE_BUDGET_MS;
  const budget = { startedAt: Date.now(), budgetMs };

  opts?.onPartStart?.(1);
  debugLog(`[gemini] ${sym} part 1/3: quote + investor + annual statements…`);
  const part1 = (await callGeminiJsonWithinBudget(
    apiKey,
    model,
    buildAnnualPrompt(sym),
    GEMINI_ANNUAL_MAX_OUTPUT_TOKENS,
    budget,
  )) as Record<string, unknown>;

  opts?.onPartStart?.(2);
  debugLog(`[gemini] ${sym} part 2/3: quarterly income + cash flow…`);
  const part2 = (await callGeminiJsonWithinBudget(
    apiKey,
    model,
    buildQuarterlyIncomeCfPrompt(sym),
    GEMINI_QUARTERLY_MAX_OUTPUT_TOKENS,
    budget,
  )) as Record<string, unknown>;

  opts?.onPartStart?.(3);
  debugLog(`[gemini] ${sym} part 3/3: quarterly balance sheet + dividends…`);
  const part3 = (await callGeminiJsonWithinBudget(
    apiKey,
    model,
    buildQuarterlyBsDivPrompt(sym),
    GEMINI_QUARTERLY_MAX_OUTPUT_TOKENS,
    budget,
  )) as Record<string, unknown>;

  const merged = {
    quote: part1.quote,
    investor: part1.investor ?? {},
    income: part1.income,
    cashFlow: part1.cashFlow,
    balanceSheet: part1.balanceSheet,
    incomeQuarterly: part2.incomeQuarterly,
    cashFlowQuarterly: part2.cashFlowQuarterly,
    balanceSheetQuarterly: part3.balanceSheetQuarterly,
    dividendQuarterly: part3.dividendQuarterly,
  };

  const normalized = normalizeGeminiStockBundleJson(sym, merged);

  return normalized;
}
