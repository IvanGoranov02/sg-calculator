/**
 * Alpha Vantage as a third source for the permanent store, used for one thing only: older
 * quarters of companies whose free sources stop short. Foreign companies that file a yearly
 * 20-F (TSM, ASML, BABA, …) send the SEC no quarterly statements, and Yahoo keeps only about
 * five quarters, so without this their quarterly charts start a year ago.
 *
 * Optional: does nothing without a key, set in the admin panel or as ALPHA_VANTAGE_API_KEY (free key, 25 requests a day;
 * one company costs 3). Quarters are only taken when they agree with what the store already
 * has (see `acceptBackfill`), and stored ones are permanent, so each company is asked once.
 */

import { readSecretSetting, SETTING_ALPHA_VANTAGE_KEY } from "@/lib/appSettings";
import { crossCheck, findSamePeriod, type PeriodRow, type SourcePeriod } from "@/lib/verified/periods";

const BASE = "https://www.alphavantage.co/query";
let blockedUntil = 0;
const TIMEOUT_MS = 15_000;
/** Quarters kept from the source: the page shows 20; a few more give the year-over-year lines. */
const MAX_QUARTERS = 28;
const DAY_MS = 86_400_000;
const SUM_TOLERANCE = 0.02;

/** Key saved in the admin panel, as last read by `loadAlphaVantageKey`. */
let savedKey: string | null = null;

function envKey(): string | null {
  return process.env.ALPHA_VANTAGE_API_KEY?.trim() || null;
}

/** The key in use: the hosting setting wins over the one saved in the admin panel. */
export function alphaVantageKey(): string | null {
  return envKey() ?? savedKey;
}

/** Reads the admin-panel key (cached for a few minutes); call before `alphaVantageKey`. */
export async function loadAlphaVantageKey(): Promise<string | null> {
  if (envKey()) return envKey();
  savedKey = await readSecretSetting(SETTING_ALPHA_VANTAGE_KEY).catch(() => savedKey);
  return savedKey;
}

/** Where the key in use comes from, for the admin panel. */
export function alphaVantageKeySource(): "env" | "saved" | null {
  return envKey() ? "env" : savedKey ? "saved" : null;
}

/** One request with the key to tell a typo from a working key; uses one of the day's requests. */
export async function checkAlphaVantageKey(key: string): Promise<{ ok: boolean; message: string | null }> {
  try {
    const res = await fetch(`${BASE}?function=GLOBAL_QUOTE&symbol=IBM&apikey=${encodeURIComponent(key)}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
    const body = (await res.json()) as Record<string, unknown>;
    if (body["Global Quote"] && typeof body["Global Quote"] === "object") return { ok: true, message: null };
    const note = [body.Information, body.Note, body["Error Message"]].find((v) => typeof v === "string") as string | undefined;
    // Out of today's requests still means the key itself is valid.
    if (note && /rate limit|requests per day|call frequency/i.test(note)) return { ok: true, message: note.slice(0, 160) };
    return { ok: false, message: note?.slice(0, 160) ?? "Unexpected answer" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message.slice(0, 120) : "Request failed" };
  }
}

/** After a new key is saved: forget an earlier rate-limit pause and use it at once. */
export function setSavedAlphaVantageKey(key: string | null): void {
  savedKey = key;
  blockedUntil = 0;
}

type AvReport = Record<string, string | undefined>;
export type AvStatements = { income: AvReport[]; balance: AvReport[]; cash: AvReport[] };

export type AvFetch =
  | { ok: true; statements: AvStatements }
  | { ok: false; reason: "rate_limited" | "not_covered" | "error"; message: string };

/** Numbers come as strings, "None" when missing. */
function num(v: string | undefined): number | null {
  if (v == null || v === "" || v === "None") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const neg = (v: number | null) => (v == null ? null : -Math.abs(v));

/** Alpha Vantage has no listing suffixes (".AS", ".L"): the US listing or ADR only. */
export function alphaVantageSymbol(symbol: string): string | null {
  const s = symbol.trim().toUpperCase();
  return /^[A-Z]{1,5}(-[A-Z])?$/.test(s) ? s.replace("-", ".") : null;
}


async function fetchFunction(fn: string, symbol: string, key: string): Promise<AvReport[] | AvFetch> {
  try {
    const res = await fetch(`${BASE}?function=${fn}&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, reason: "error", message: `HTTP ${res.status}` };
    const body = (await res.json()) as Record<string, unknown>;
    // Limits and key problems come back as 200 with a note instead of data.
    const note = [body.Information, body.Note, body["Error Message"]].find((v) => typeof v === "string") as string | undefined;
    if (note) {
      const limited = /rate limit|requests per day|call frequency|premium/i.test(note);
      return { ok: false, reason: limited ? "rate_limited" : "error", message: note.slice(0, 160) };
    }
    const q = body.quarterlyReports;
    return Array.isArray(q) ? (q as AvReport[]) : [];
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message.slice(0, 120) : "fetch failed" };
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The three quarterly statements, one request after another (the free plan dislikes bursts). */
export async function fetchAlphaVantageStatements(symbolRaw: string): Promise<AvFetch> {
  const key = alphaVantageKey();
  if (!key) return { ok: false, reason: "error", message: "No key" };
  const symbol = alphaVantageSymbol(symbolRaw);
  if (!symbol) return { ok: false, reason: "not_covered", message: "Not a US listing" };
  if (Date.now() < blockedUntil) return { ok: false, reason: "rate_limited", message: "Daily limit reached earlier" };
  const out: AvReport[][] = [];
  for (const fn of ["INCOME_STATEMENT", "BALANCE_SHEET", "CASH_FLOW"]) {
    if (out.length) await pause(1_200);
    const r = await fetchFunction(fn, symbol, key);
    if (!Array.isArray(r)) {
      if (!r.ok && r.reason === "rate_limited") blockedUntil = Date.now() + 60 * 60_000;
      return r;
    }
    out.push(r);
  }
  if (out[0].length === 0) return { ok: false, reason: "not_covered", message: "No quarterly statements" };
  return { ok: true, statements: { income: out[0], balance: out[1], cash: out[2] } };
}

/** Quarters in the store's shape, newest last, in the currency the source reports them in. */
export function alphaVantagePeriods(s: AvStatements): { currency: string | null; periods: SourcePeriod[] } {
  const byEnd = (list: AvReport[]) => new Map(list.filter((r) => r.fiscalDateEnding).map((r) => [r.fiscalDateEnding!.slice(0, 10), r]));
  const bal = byEnd(s.balance);
  const cash = byEnd(s.cash);
  const currencies = new Set(s.income.map((r) => r.reportedCurrency).filter((c): c is string => !!c && c !== "None"));
  const periods: SourcePeriod[] = [];
  for (const r of s.income) {
    const end = r.fiscalDateEnding?.slice(0, 10);
    if (!end || !/^\d{4}-\d{2}-\d{2}$/.test(end)) continue;
    const revenue = num(r.totalRevenue) ?? 0;
    const netIncome = num(r.netIncome) ?? 0;
    if (revenue === 0 && netIncome === 0) continue;
    const b = bal.get(end);
    const c = cash.get(end);
    const shares = num(b?.commonStockSharesOutstanding);
    const ocf = num(c?.operatingCashflow);
    const capex = neg(num(c?.capitalExpenditures));
    const debt = num(b?.shortLongTermDebtTotal);
    const cashEq = num(b?.cashAndCashEquivalentsAtCarryingValue);
    periods.push({
      kind: "Q",
      end,
      data: {
        inc: {
          revenue,
          grossProfit: num(r.grossProfit) ?? 0,
          operatingExpenses: num(r.operatingExpenses) ?? 0,
          netIncome,
          operatingIncome: num(r.operatingIncome) ?? undefined,
          ebitda: num(r.ebitda) ?? undefined,
          // Per share only as a check value; dropped unless it matches the other source (see below).
          dilutedEps: shares && shares > 0 ? netIncome / shares : undefined,
          dilutedAverageShares: shares ?? undefined,
        },
        cf: c
          ? {
              freeCashFlow: ocf != null ? ocf + (capex ?? 0) : 0,
              operatingCashFlow: ocf,
              capitalExpenditure: capex,
              investingCashFlow: num(c.cashflowFromInvestment),
              financingCashFlow: num(c.cashflowFromFinancing),
              dividendsPaid: neg(num(c.dividendPayout) ?? num(c.dividendPayoutCommonStock)),
              stockRepurchase: neg(num(c.paymentsForRepurchaseOfCommonStock)),
            }
          : undefined,
        bs: b
          ? {
              totalAssets: num(b.totalAssets),
              totalDebt: debt,
              netDebt: debt != null && cashEq != null ? debt - cashEq : null,
              stockholdersEquity: num(b.totalShareholderEquity),
              cashAndCashEquivalents: cashEq,
              totalCurrentAssets: num(b.totalCurrentAssets),
              totalCurrentLiabilities: num(b.totalCurrentLiabilities),
              inventory: num(b.inventory),
              accountsReceivable: num(b.currentNetReceivables),
              goodwill: num(b.goodwill),
              longTermDebt: num(b.longTermDebt),
              capitalLeaseObligations: num(b.capitalLeaseObligations),
            }
          : undefined,
      },
    });
  }
  periods.sort((a, b) => a.end.localeCompare(b.end));
  return { currency: currencies.size === 1 ? [...currencies][0] : null, periods: periods.slice(-MAX_QUARTERS) };
}

export type BackfillCheck = { rows: SourcePeriod[]; reason: string | null; overlap: number };

const near = (a: number, b: number, tol: number) => {
  const base = Math.max(Math.abs(a), Math.abs(b));
  return base === 0 || Math.abs(a - b) / base <= tol;
};

/**
 * Which source quarters may join the store. The source must report in the store's currency,
 * agree with every quarter both have (revenue, net income, cash flow, assets), and its
 * quarters must add up to the filed fiscal years they fall in. Anything else is refused as a
 * whole: one wrong currency or unit would make every old quarter wrong.
 */
export function acceptBackfill(
  source: { currency: string | null; periods: SourcePeriod[] },
  known: PeriodRow[],
  storeCurrency: string | null,
): BackfillCheck {
  const none = (reason: string, overlap = 0): BackfillCheck => ({ rows: [], reason, overlap });
  if (source.periods.length === 0) return none("no quarters");
  if (storeCurrency && source.currency && source.currency.toUpperCase() !== storeCurrency.toUpperCase()) {
    return none(`reports in ${source.currency}, stored data is in ${storeCurrency}`);
  }
  const knownQ = known.filter((r) => r.kind === "Q");
  const knownA = known.filter((r) => r.kind === "A");
  let overlap = 0;
  let epsOk = true;
  const fresh: SourcePeriod[] = [];
  for (const p of source.periods) {
    const same = findSamePeriod(knownQ, p.end, p.data);
    if (!same) {
      fresh.push(p);
      continue;
    }
    const check = crossCheck(same.data, p.data);
    if (check.compared === 0) continue;
    if (check.mismatches.length) return none(`disagrees on ${same.end}: ${check.mismatches[0]}`, overlap);
    overlap++;
    const e = same.data.inc.dilutedEps;
    const mine = p.data.inc.dilutedEps;
    if (e == null || mine == null || !near(e, mine, 0.05)) epsOk = false;
  }
  if (overlap === 0) return none("no quarter to compare with");
  if (!epsOk) {
    // Share counts mean different things across sources (ADR vs ordinary shares): keep the
    // statements, not a per-share figure that might be off by the ADR ratio.
    for (const p of fresh) {
      delete p.data.inc.dilutedEps;
      delete p.data.inc.dilutedAverageShares;
    }
  }
  // A filed fiscal year with all four quarters known must add up; otherwise its new quarters go.
  const dropped = new Set<SourcePeriod>();
  for (const fy of knownA) {
    const fyEnd = Date.parse(fy.end);
    const inYear = (end: string) => {
      const d = (fyEnd - Date.parse(end)) / DAY_MS;
      return d >= -10 && d < 355;
    };
    const mine = fresh.filter((p) => inYear(p.end));
    if (mine.length === 0) continue;
    const quarters = [...knownQ.filter((q) => inYear(q.end)), ...mine];
    if (quarters.length !== 4) continue;
    const rev = quarters.reduce((a, q) => a + q.data.inc.revenue, 0);
    const ni = quarters.reduce((a, q) => a + q.data.inc.netIncome, 0);
    const okRev = fy.data.inc.revenue === 0 || near(rev, fy.data.inc.revenue, SUM_TOLERANCE);
    const okNi = fy.data.inc.netIncome === 0 || near(ni, fy.data.inc.netIncome, SUM_TOLERANCE * 2);
    if (!okRev || !okNi) for (const p of mine) dropped.add(p);
  }
  const rows = fresh.filter((p) => !dropped.has(p));
  if (rows.length === 0) return none(dropped.size ? "quarters do not add up to the filed years" : "nothing new", overlap);
  return { rows, reason: null, overlap };
}
