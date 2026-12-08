/**
 * Alpha Vantage as a third source for the permanent store, used for one thing only: older
 * history. It has about 20 years of yearly and quarterly statements (from 2006), more than the
 * SEC's structured data (2009 on) and far more than Yahoo (4 years, 5 quarters). Foreign
 * companies that file a yearly 20-F (TSM, ASML, BABA, …) send the SEC no quarterly statements,
 * so for them it is the only source of older quarters.
 *
 * Optional: does nothing without a key, set in the admin panel or as ALPHA_VANTAGE_API_KEY
 * (free key, 25 requests a day; one company costs 3, so about 8 companies a day). Periods are
 * only taken when the source agrees with what the store already has (see `acceptBackfill`),
 * and stored ones are permanent, so each company is asked once.
 */

import { readSecretSetting, readSetting, SETTING_ALPHA_VANTAGE_KEY, writeSetting } from "@/lib/appSettings";
import { crossCheck, findSamePeriod, type PeriodRow, type SourcePeriod } from "@/lib/verified/periods";

const BASE = "https://www.alphavantage.co/query";
/** Until when the day's requests are used up (shared through the database by every server). */
let blockedUntil = 0;
const SETTING_BLOCKED_UNTIL = "alphaVantageBlockedUntil";
/** After the daily limit: try again this much later (the reset time is not published). */
const DAILY_BLOCK_MS = 6 * 60 * 60_000;
const TIMEOUT_MS = 15_000;
const DAY_MS = 86_400_000;
const SUM_TOLERANCE = 0.02;
/** A source period this close to a stored one is that period; never added as a new one. */
const SAME_PERIOD_DAYS = 45;
/** Share of shared periods that must agree; restated old years may differ, units may not. */
const MIN_AGREEMENT = 0.8;
/** The newest shared periods must agree on revenue and net income (a wrong unit or currency shows there). */
const NEWEST_MUST_AGREE = 2;
/** Per-second limit hit (another server asked at the same moment): wait and ask again. */
const BURST_RETRIES = 3;
const BURST_WAIT_MS = 3_000;

/** Key saved in the admin panel, as last read by `loadAlphaVantageKey`. */
let savedKey: string | null = null;

function envKey(): string | null {
  return process.env.ALPHA_VANTAGE_API_KEY?.trim() || null;
}

/** The key in use: the hosting setting wins over the one saved in the admin panel. */
export function alphaVantageKey(): string | null {
  return envKey() ?? savedKey;
}

/** Reads the admin-panel key and the shared daily-limit pause (cached for a few minutes). */
export async function loadAlphaVantageKey(): Promise<string | null> {
  const blocked = Number(await readSetting(SETTING_BLOCKED_UNTIL).catch(() => null));
  if (Number.isFinite(blocked) && blocked > blockedUntil) blockedUntil = blocked;
  if (envKey()) return envKey();
  savedKey = await readSecretSetting(SETTING_ALPHA_VANTAGE_KEY).catch(() => savedKey);
  return savedKey;
}

/** True while the day's requests are used up: no company is queued for history meanwhile. */
export function alphaVantageBlocked(now = Date.now()): boolean {
  return now < blockedUntil;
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
  void writeSetting(SETTING_BLOCKED_UNTIL, null).catch(() => undefined);
}

type AvReport = Record<string, string | undefined>;
type AvSet = { income: AvReport[]; balance: AvReport[]; cash: AvReport[] };
/** Quarterly reports, and the yearly ones when asked for. */
export type AvStatements = AvSet & { annual?: AvSet };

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


type AvLists = { quarterly: AvReport[]; annual: AvReport[] };

async function fetchFunction(fn: string, symbol: string, key: string): Promise<AvLists | AvFetch> {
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
      const limited = /rate limit|per day|per second|call frequency|spreading out|burst/i.test(note);
      return { ok: false, reason: limited ? "rate_limited" : "error", message: note.slice(0, 160) };
    }
    const list = (v: unknown) => (Array.isArray(v) ? (v as AvReport[]) : []);
    return { quarterly: list(body.quarterlyReports), annual: list(body.annualReports) };
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message.slice(0, 120) : "fetch failed" };
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const isBurst = (message: string) => /per second|spreading out|burst/i.test(message) && !/per day|daily/i.test(message);

/** One company at a time on this server: two at once would trip the per-second limit. */
let queue: Promise<unknown> = Promise.resolve();

/** The three statements (yearly and quarterly), one request after another. */
export function fetchAlphaVantageStatements(symbolRaw: string): Promise<AvFetch> {
  const run = queue.then(() => fetchStatementsNow(symbolRaw));
  queue = run.catch(() => undefined);
  return run;
}

async function fetchStatementsNow(symbolRaw: string): Promise<AvFetch> {
  const key = alphaVantageKey();
  if (!key) return { ok: false, reason: "error", message: "No key" };
  const symbol = alphaVantageSymbol(symbolRaw);
  if (!symbol) return { ok: false, reason: "not_covered", message: "Not a US listing" };
  if (alphaVantageBlocked()) return { ok: false, reason: "rate_limited", message: "Daily limit reached earlier" };
  const out: AvLists[] = [];
  for (const fn of ["INCOME_STATEMENT", "BALANCE_SHEET", "CASH_FLOW"]) {
    if (out.length) await pause(1_500);
    let r = await fetchFunction(fn, symbol, key);
    for (let retry = 0; retry < BURST_RETRIES && "ok" in r && !r.ok && isBurst(r.message); retry++) {
      await pause(BURST_WAIT_MS * (retry + 1));
      r = await fetchFunction(fn, symbol, key);
    }
    if ("ok" in r) {
      if (!r.ok && r.reason === "rate_limited") {
        // Out of the day's requests: pause every server, not only this one. A burst warning only pauses briefly.
        const daily = /per day|daily/i.test(r.message);
        blockedUntil = Date.now() + (daily ? DAILY_BLOCK_MS : 60_000);
        if (daily) await writeSetting(SETTING_BLOCKED_UNTIL, String(blockedUntil)).catch(() => undefined);
      }
      return r;
    }
    out.push(r);
  }
  const [inc, bal, cash] = out;
  if (inc.quarterly.length === 0 && inc.annual.length === 0) return { ok: false, reason: "not_covered", message: "No statements" };
  return {
    ok: true,
    statements: {
      income: inc.quarterly,
      balance: bal.quarterly,
      cash: cash.quarterly,
      annual: { income: inc.annual, balance: bal.annual, cash: cash.annual },
    },
  };
}

/** Years and quarters in the store's shape, oldest first, in the currency the source reports them in. */
export function alphaVantagePeriods(s: AvStatements): { currency: string | null; periods: SourcePeriod[] } {
  const quarterly = mapReports("Q", s);
  const annual = s.annual ? mapReports("A", s.annual) : { currencies: [], periods: [] };
  const currencies = new Set([...quarterly.currencies, ...annual.currencies]);
  const periods = [...annual.periods, ...quarterly.periods].sort((a, b) => a.end.localeCompare(b.end) || a.kind.localeCompare(b.kind));
  return { currency: currencies.size === 1 ? [...currencies][0] : null, periods };
}

function mapReports(kind: "A" | "Q", s: AvSet): { currencies: string[]; periods: SourcePeriod[] } {
  const byEnd = (list: AvReport[]) => new Map(list.filter((r) => r.fiscalDateEnding).map((r) => [r.fiscalDateEnding!.slice(0, 10), r]));
  const bal = byEnd(s.balance);
  const cash = byEnd(s.cash);
  const currencies = [...new Set(s.income.map((r) => r.reportedCurrency).filter((c): c is string => !!c && c !== "None"))];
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
      kind,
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
  return { currencies, periods };
}

export type BackfillCheck = {
  rows: SourcePeriod[];
  reason: string | null;
  overlap: number;
  /** Years whose quarters were left out or partly left out, and why. */
  notes?: string[];
};

const big = (v: number) => {
  const a = Math.abs(v);
  return a >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : a >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : String(Math.round(v));
};

const near = (a: number, b: number, tol: number) => {
  const base = Math.max(Math.abs(a), Math.abs(b));
  return base === 0 || Math.abs(a - b) / base <= tol;
};

const dayGap = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / DAY_MS;

/**
 * Which source periods may join the store. The source must report in the store's currency and
 * agree with the periods both have: at least 80% of them, and the newest ones all (a wrong
 * currency or unit shows on every period, a restated old year only on that one). Only periods
 * the store lacks are added, never one close to a stored period, and new quarters must add up
 * to the filed fiscal years they fall in.
 */
export function acceptBackfill(
  source: { currency: string | null; periods: SourcePeriod[] },
  known: PeriodRow[],
  storeCurrency: string | null,
): BackfillCheck {
  const none = (reason: string, overlap = 0): BackfillCheck => ({ rows: [], reason, overlap });
  if (source.periods.length === 0) return none("no periods");
  if (storeCurrency && source.currency && source.currency.toUpperCase() !== storeCurrency.toUpperCase()) {
    return none(`reports in ${source.currency}, stored data is in ${storeCurrency}`);
  }
  const knownOf = (kind: "A" | "Q") => known.filter((r) => r.kind === kind && !r.data.prelim);
  const knownQ = knownOf("Q");
  const knownA = knownOf("A");
  const shared: { end: string; ok: boolean; core: boolean; why: string | null; epsOk: boolean }[] = [];
  const fresh: SourcePeriod[] = [];
  for (const p of source.periods) {
    const list = p.kind === "A" ? knownA : knownQ;
    const same = findSamePeriod(list, p.end, p.data);
    if (!same) {
      // Close to a stored period but not matching it: the same period, differently reported.
      if (!list.some((k) => Math.abs(dayGap(k.end, p.end)) <= SAME_PERIOD_DAYS)) fresh.push(p);
      continue;
    }
    const check = crossCheck(same.data, p.data);
    if (check.compared === 0) continue;
    const e = same.data.inc.dilutedEps;
    const mine = p.data.inc.dilutedEps;
    shared.push({
      end: same.end,
      ok: check.mismatches.length === 0,
      core: !check.mismatches.some((m) => m.startsWith("revenue") || m.startsWith("net income")),
      why: check.mismatches[0] ?? null,
      epsOk: e != null && mine != null && near(e, mine, 0.05),
    });
  }
  const overlap = shared.filter((x) => x.ok).length;
  if (shared.length === 0) return none("no period to compare with");
  const newest = [...shared].sort((a, b) => b.end.localeCompare(a.end)).slice(0, NEWEST_MUST_AGREE);
  if (newest.some((x) => !x.core) || overlap / shared.length < MIN_AGREEMENT) {
    const examples = shared
      .filter((x) => !x.ok)
      .slice(-3)
      .map((x) => `${x.end} ${x.why}`)
      .join("; ");
    return none(`disagrees with stored data on ${shared.length - overlap} of ${shared.length} shared periods (${examples})`, overlap);
  }
  if (shared.some((x) => !x.epsOk)) {
    // Share counts mean different things across sources (ADR vs ordinary shares): keep the
    // statements, not a per-share figure that might be off by the ADR ratio.
    for (const p of fresh) {
      delete p.data.inc.dilutedEps;
      delete p.data.inc.dilutedAverageShares;
    }
  }
  // A fiscal year (filed, or new from the source) with all four quarters known must add up;
  // otherwise its new quarters go.
  const years = [...knownA, ...fresh.filter((p) => p.kind === "A")];
  const allQ = [...knownQ, ...fresh.filter((p) => p.kind === "Q")];
  const dropped = new Set<SourcePeriod>();
  const notes: string[] = [];
  for (const fy of years) {
    const inYear = (end: string) => {
      const d = dayGap(fy.end, end);
      return d >= -10 && d < 355;
    };
    const mine = fresh.filter((p) => p.kind === "Q" && inYear(p.end));
    if (mine.length === 0) continue;
    const quarters = allQ.filter((q) => inYear(q.end));
    if (quarters.length !== 4) continue;
    const rev = quarters.reduce((a, q) => a + q.data.inc.revenue, 0);
    const ni = quarters.reduce((a, q) => a + q.data.inc.netIncome, 0);
    const okRev = fy.data.inc.revenue === 0 || near(rev, fy.data.inc.revenue, SUM_TOLERANCE);
    const okNi = fy.data.inc.netIncome === 0 || near(ni, fy.data.inc.netIncome, SUM_TOLERANCE * 2);
    if (okRev && okNi) continue;
    const year = fy.end.slice(0, 4);
    // One wrong quarter (reported cumulative, or in other units) is recognisable: the year minus
    // the other three gives a plausible quarter in its place. Then only that one goes; the store
    // computes it from the year (see deriveMissingQuarters). Otherwise the year's new quarters go.
    const culprits = mine.filter((p) => {
      const rest = quarters.filter((q) => q !== p);
      const dRev = fy.data.inc.revenue - rest.reduce((a, q) => a + q.data.inc.revenue, 0);
      const dNi = fy.data.inc.netIncome - rest.reduce((a, q) => a + q.data.inc.netIncome, 0);
      const mean = rest.reduce((a, q) => a + q.data.inc.revenue, 0) / rest.length;
      const niScale = Math.max(Math.abs(fy.data.inc.netIncome), ...rest.map((q) => Math.abs(q.data.inc.netIncome)));
      const plausible = dRev > mean * 0.25 && dRev < mean * 4 && Math.abs(dNi) <= niScale * 1.5;
      return plausible && !near(p.data.inc.revenue, dRev, SUM_TOLERANCE);
    });
    if (culprits.length === 1 && fy.data.inc.revenue !== 0 && fy.data.inc.netIncome !== 0) {
      dropped.add(culprits[0]!);
      notes.push(`${year}: quarter ${culprits[0]!.end} recomputed from the year (source had ${big(culprits[0]!.data.inc.revenue)} revenue)`);
    } else {
      for (const p of mine) dropped.add(p);
      notes.push(`${year}: quarters left out, they add up to ${big(rev)} revenue / ${big(ni)} net income, the year to ${big(fy.data.inc.revenue)} / ${big(fy.data.inc.netIncome)}`);
    }
  }
  const rows = fresh.filter((p) => !dropped.has(p));
  if (rows.length === 0) {
    return { ...none(dropped.size ? `quarters do not add up to the fiscal years (${notes.join("; ")})` : "nothing new", overlap), notes };
  }
  return { rows, reason: null, overlap, notes };
}

/**
 * Stored quarters from this source in fiscal years they do not add up to (revenue or net
 * income off the stored year). Taken under earlier, looser rules; they go, and a single
 * missing quarter is then computed from the year. Filed quarters are never touched.
 */
export function backfillQuartersFailingYears(rows: PeriodRow[]): { kind: "Q"; end: string }[] {
  const quarters = rows.filter((r) => r.kind === "Q" && !r.data.prelim && !r.data.derived);
  const out: { kind: "Q"; end: string }[] = [];
  for (const fy of rows.filter((r) => r.kind === "A")) {
    const inYear = quarters.filter((q) => {
      const d = dayGap(fy.end, q.end);
      return d >= -10 && d < 355;
    });
    const mine = inYear.filter((q) => q.source === "alphavantage");
    if (inYear.length !== 4 || mine.length === 0) continue;
    const rev = inYear.reduce((a, q) => a + q.data.inc.revenue, 0);
    const ni = inYear.reduce((a, q) => a + q.data.inc.netIncome, 0);
    const okRev = fy.data.inc.revenue === 0 || near(rev, fy.data.inc.revenue, SUM_TOLERANCE);
    const okNi = fy.data.inc.netIncome === 0 || near(ni, fy.data.inc.netIncome, SUM_TOLERANCE * 2);
    if (!okRev || !okNi) for (const q of mine) out.push({ kind: "Q", end: q.end });
  }
  return out;
}
