import { fetchCompanyFacts, lookupCik } from "@/lib/edgar/client";
import { bankSeriesFromCompanyFacts, emptyInvestorMetrics } from "@/lib/edgar/normalize";
import { FUNDAMENTALS_HISTORY_YEARS, STORE_HISTORY_YEARS, trimBundleToFundamentalsWindow } from "@/lib/fundamentalsHistoryLimits";
import { sanitizeBundleDilutedShares } from "@/lib/shareCountSanity";
import type { CompanySegments, StockAnalysisBundle } from "@/lib/stockAnalysisTypes";
import {
  listCompanies,
  postponeCompany,
  readCompanies,
  readCompany,
  readPeriods,
  saveCompanyState,
  writePeriods,
  type CompanyRow,
  type CompanyStatus,
} from "@/lib/verified/periodStore";
import {
  applyBankTemplate,
  applyStoreChanges,
  deriveMissingQuarters,
  dropBankLines,
  looksLikeBank,
  mergePeriods,
  nextCheckTime,
  planStoreChanges,
  releasePeriods,
  rowsToStatements,
  secPeriods,
  storeCoverage,
  yahooPeriods,
  type MergeIssue,
  type PeriodRow,
  type ReleaseQuarter,
  type StoreStatements,
} from "@/lib/verified/periods";
import { SEGMENT_SYMBOLS, refreshSegmentsIfDue, segmentsDue } from "@/lib/verified/segments";
import { UNIVERSE, isInUniverse } from "@/lib/verified/universe";
import { buildStatementsFromFacts } from "@/lib/verified/verify";
import { yahooFinance } from "@/lib/yahooFinanceClient";
import { fetchYahooFundamentalsPayload } from "@/lib/yahooFundamentalsMerge";
import {
  acceptBackfill,
  alphaVantageBlocked,
  alphaVantageKey,
  alphaVantagePeriods,
  backfillQuartersFailingYears,
  fetchAlphaVantageStatements,
  loadAlphaVantageKey,
} from "@/lib/verified/alphaVantage";

/**
 * Bump when the way periods are built changes (normalizer fix, new stored lines). Companies
 * built with an older version are rebuilt once, replacing their stored periods.
 */
export const STORE_VERSION = 1;

/**
 * Bump when a build would now collect more history than before (deeper filings, a new
 * source). Companies built with an older depth are rebuilt by the queue, largest first, a
 * few dozen per run, without replacing anything stored. 2 = whole filing history + computed
 * missing quarters.
 */
export const HISTORY_DEPTH = 2;
/** Page views read this many recent years; the whole history is served on demand. */
const PAGE_YEARS = FUNDAMENTALS_HISTORY_YEARS + 2;

function pageSince(now = Date.now()): string {
  return new Date(now - PAGE_YEARS * 366 * DAY_MS).toISOString().slice(0, 10);
}

const DAY_MS = 86_400_000;
/** Company-level "verified": deep filing history, no disagreement, real overlap with source two. */
const VERIFIED_MIN_ANNUAL = 4;
const VERIFIED_MIN_QUARTERS = 16;

export type StoreMeta = {
  status: CompanyStatus;
  /** "store" = the page is served from the store alone; "overlay" = stored periods laid over the regular pipeline. */
  mode: "store" | "overlay";
  latestQuarter: string | null;
  periods: number;
  verifiedPeriods: number;
  builtAt: string | null;
  /** End of the oldest stored period (the "all years" view reaches back to it). */
  historyFrom?: string | null;
  /** What became of the older history from the third source, when it was asked. */
  history?: string | null;
};

export type BuildOutcome = {
  symbol: string;
  status: CompanyStatus;
  periods: number;
  verifiedPeriods: number;
  added: number;
  latestQuarter: string | null;
  issues: MergeIssue[];
};

export type FreshCompany = {
  name: string | null;
  currency: string | null;
  profile: "bank" | "general";
  rows: PeriodRow[];
  issues: MergeIssue[];
  hasSec: boolean;
  /** Filing periods alone (before the merge), for the company-level verdict. */
  secAnnual: number;
  secQuarters: number;
  /** Quarters as announced (revenue, net income), which arrive before the statements. */
  release: ReleaseQuarter[];
};

/**
 * Revenue and net income per quarter from Yahoo's earnings summary. It is updated on the day
 * results are announced, while the statements (SEC and Yahoo alike) wait for the quarterly
 * report, which can come weeks later.
 */
async function fetchReleaseQuarters(symbol: string): Promise<ReleaseQuarter[]> {
  try {
    const r = await yahooFinance.quoteSummary(symbol, { modules: ["earnings"] });
    const fin = r.earnings?.financialsChart?.quarterly ?? [];
    const ends = new Map<string, number>();
    for (const e of r.earnings?.earningsChart?.quarterly ?? []) {
      const end = (e as { periodEndDate?: unknown }).periodEndDate;
      if (typeof end === "number" && end > 0) ends.set(String(e.date), end);
    }
    const out: ReleaseQuarter[] = [];
    for (const q of fin) {
      const end = ends.get(String(q.date));
      if (end == null || typeof q.revenue !== "number" || typeof q.earnings !== "number") continue;
      out.push({ periodEnd: new Date(end * 1000).toISOString().slice(0, 10), revenue: q.revenue, netIncome: q.earnings });
    }
    return out;
  } catch {
    return [];
  }
}

/** Ask both sources and merge them period by period. No database access. */
export async function fetchFreshCompany(symbolRaw: string): Promise<FreshCompany> {
  const symbol = symbolRaw.trim().toUpperCase();
  const [facts, yahoo, release] = await Promise.all([
    lookupCik(symbol).then((entry) => (entry ? fetchCompanyFacts(entry.cik) : null)),
    fetchYahooFundamentalsPayload(symbol),
    fetchReleaseQuarters(symbol),
  ]);
  const statements = facts ? buildStatementsFromFacts(symbol, facts) : null;
  const sec = statements ? secPeriods(statements, facts ? bankSeriesFromCompanyFacts(facts) : null) : [];
  const yh = yahoo ? yahooPeriods(yahoo) : [];
  const bank = looksLikeBank(sec.length ? sec : yh);
  if (bank) {
    applyBankTemplate(sec);
    applyBankTemplate(yh);
  } else {
    dropBankLines(sec);
    dropBankLines(yh);
  }
  const merged = mergePeriods(symbol, sec, yh, { bank });
  return {
    name: statements?.name ?? null,
    currency: statements?.currency ?? null,
    profile: bank ? "bank" : "general",
    rows: merged.rows,
    issues: merged.issues,
    hasSec: sec.length > 0,
    secAnnual: sec.filter((p) => p.kind === "A").length,
    secQuarters: sec.filter((p) => p.kind === "Q").length,
    release,
  };
}

/** Company-level verdict from the stored rows and what the last build reported. */
export function companyStatus(rows: PeriodRow[], fresh: Pick<FreshCompany, "issues" | "secAnnual" | "secQuarters">): CompanyStatus {
  if (rows.length === 0) return "failed";
  const cov = storeCoverage(rows);
  const verifiedAnnual = rows.filter((r) => r.kind === "A" && r.trust === "verified").length;
  const verifiedQuarters = rows.filter((r) => r.kind === "Q" && r.trust === "verified").length;
  // "Verified" is a claim about everything the page shows: no disputed period, and no
  // recent period that rests on one source alone.
  const shown = [...rows.filter((r) => r.kind === "A").slice(-5), ...rows.filter((r) => r.kind === "Q").slice(-20)];
  const clean = fresh.issues.length === 0 && !shown.some((r) => r.trust === "disputed" || r.trust === "single");
  const deep = fresh.secAnnual >= VERIFIED_MIN_ANNUAL && fresh.secQuarters >= VERIFIED_MIN_QUARTERS && cov.full;
  return clean && deep && verifiedAnnual >= 2 && verifiedQuarters >= 2 ? "verified" : "partial";
}

/**
 * Fetch, merge and store one company. Stored periods are permanent: only new periods are
 * added and weaker ones upgraded. `force` (admin rebuild, version bump) replaces them.
 */
export async function buildCompany(symbolRaw: string, opts?: { force?: boolean }): Promise<BuildOutcome> {
  const symbol = symbolRaw.trim().toUpperCase();
  const [fresh, existing, prev] = await Promise.all([
    fetchFreshCompany(symbol),
    readPeriods(symbol),
    readCompany(symbol),
    loadAlphaVantageKey(),
  ]);
  const now = Date.now();
  if (fresh.rows.length === 0 && existing.length > 0) {
    // Sources did not answer; what is stored stays as it is.
    await postponeCompany(symbol, new Date(now + DAY_MS));
    const cov = storeCoverage(existing);
    return {
      symbol,
      status: prev?.status ?? "partial",
      periods: cov.total,
      verifiedPeriods: cov.verified,
      added: 0,
      latestQuarter: cov.latestQuarter,
      issues: [{ code: "sources_unavailable", message: "Sources did not answer; stored data kept." }],
    };
  }
  const force = opts?.force === true || (prev != null && prev.version !== STORE_VERSION);
  const changes = planStoreChanges(existing, fresh.rows, force);
  if (changes.upserts.length || changes.deletes.length) await writePeriods(symbol, changes);
  let rows = applyStoreChanges(existing, changes);
  let backfill = carriedBackfillMarker(prev, force);
  if (!backfill && wantsBackfill(fresh.profile, rows)) {
    const out = await backfillQuarters(symbol, rows, fresh.currency ?? prev?.currency ?? null);
    backfill = out.marker;
    if (out.rows.length) {
      const extra = planStoreChanges(rows, out.rows);
      if (extra.upserts.length || extra.deletes.length) await writePeriods(symbol, extra);
      rows = applyStoreChanges(rows, extra);
    }
  }
  // Results announced, report not filed yet: keep the announced figures until it is.
  if (fresh.profile === "general") {
    const announced = releasePeriods(fresh.release, rows).map(
      (p): PeriodRow => ({ symbol, kind: p.kind, end: p.end, trust: "single", source: "release", data: p.data }),
    );
    if (announced.length) {
      const add = planStoreChanges(rows, announced);
      if (add.upserts.length || add.deletes.length) await writePeriods(symbol, add);
      rows = applyStoreChanges(rows, add);
    }
  }
  // Third-source quarters that do not add up to their stored fiscal year go.
  const inconsistent = backfillQuartersFailingYears(rows);
  if (inconsistent.length) {
    const drop = { upserts: [], deletes: inconsistent };
    await writePeriods(symbol, drop);
    rows = applyStoreChanges(rows, drop);
  }
  // A quarter no source has, between filed ones: the fiscal year minus its other three.
  const computed = deriveMissingQuarters(rows).map(
    (p): PeriodRow => ({ symbol, kind: p.kind, end: p.end, trust: "single", source: "derived", data: p.data }),
  );
  if (computed.length) {
    const add = planStoreChanges(rows, computed);
    if (add.upserts.length || add.deletes.length) await writePeriods(symbol, add);
    rows = applyStoreChanges(rows, add);
  }
  const cov = storeCoverage(rows);
  const status = companyStatus(rows, fresh);
  const latest = rows.filter((r) => r.kind === "Q").pop();
  // The newest quarter came from one source although the company files with the SEC, or only
  // its announcement is known: the report usually follows within days and replaces the row.
  const awaitingConfirmation =
    (latest?.data.prelim === true && now - Date.parse(latest.end) < 150 * DAY_MS) ||
    (fresh.hasSec && latest?.trust === "single" && now - Date.parse(latest.end) < 100 * DAY_MS);
  await saveCompanyState({
    symbol,
    name: fresh.name ?? prev?.name ?? null,
    currency: fresh.currency ?? prev?.currency ?? null,
    profile: fresh.profile,
    status,
    issues: [
      ...(fresh.issues.length ? fresh.issues : rows.length ? [] : [{ code: "no_data", message: "Neither source has statements for this symbol." }]),
      ...(backfill ? [backfill] : []),
    ],
    latestQuarter: cov.latestQuarter,
    periods: cov.total,
    verifiedPeriods: cov.verified,
    full: cov.full,
    version: STORE_VERSION,
    depth: HISTORY_DEPTH,
    historyFrom: rows.reduce<string | null>((min, r) => (min == null || r.end < min ? r.end : min), null),
    // Out of today's requests: try the older quarters again tomorrow.
    nextCheckAt: new Date(
      backfill?.code === BACKFILL_WAIT
        ? Math.min(nextCheckTime(cov, { now, hasRows: rows.length > 0, awaitingConfirmation }), now + DAY_MS)
        : nextCheckTime(cov, { now, hasRows: rows.length > 0, awaitingConfirmation }),
    ),
    built: true,
  });
  return {
    symbol,
    status,
    periods: cov.total,
    verifiedPeriods: cov.verified,
    added: changes.upserts.length,
    latestQuarter: cov.latestQuarter,
    issues: fresh.issues,
  };
}

/* ------------------------------------------------------------------ */
/* Older history from a third source                                    */
/* ------------------------------------------------------------------ */

// Codes carry the rules' version: a company handled under older rules is asked again once
// (backfill_* = short histories only; history_* = no repair of a wrong quarter).
const BACKFILL_DONE = "history3_done";
const BACKFILL_NONE = "history3_none";
const BACKFILL_WAIT = "history3_wait";
const HISTORY_CODES = new Set([BACKFILL_DONE, BACKFILL_NONE, BACKFILL_WAIT]);
/** Companies asked for older history per queue run: the free plan serves about 8 a day. */
export const HISTORY_PER_RUN = 8;

/** A finished attempt (filled or nothing usable) is not repeated; an admin rebuild tries again. */
function carriedBackfillMarker(prev: CompanyRow | null, force: boolean): MergeIssue | null {
  if (force || !prev) return null;
  return prev.issues.find((i) => i.code === BACKFILL_DONE || i.code === BACKFILL_NONE) ?? null;
}

/** Every company's history may be extended (banks report other lines there, so not theirs). */
function wantsBackfill(profile: "bank" | "general", rows: PeriodRow[]): boolean {
  return alphaVantageKey() != null && !alphaVantageBlocked() && profile === "general" && rows.length > 0;
}

/** Stored companies whose older history should be asked for now. */
export function backfillDue(
  c: Pick<CompanyRow, "profile" | "periods" | "issues" | "nextCheckAt">,
  now = Date.now(),
): boolean {
  if (alphaVantageKey() == null || alphaVantageBlocked(now) || c.profile !== "general" || c.periods === 0) return false;
  if (c.issues.some((i) => i.code === BACKFILL_DONE || i.code === BACKFILL_NONE)) return false;
  const waiting = c.issues.some((i) => i.code === BACKFILL_WAIT);
  return !waiting || (c.nextCheckAt != null && Date.parse(c.nextCheckAt) <= now);
}

async function backfillQuarters(
  symbol: string,
  rows: PeriodRow[],
  currency: string | null,
): Promise<{ rows: PeriodRow[]; marker: MergeIssue }> {
  const got = await fetchAlphaVantageStatements(symbol);
  if (!got.ok) {
    return {
      rows: [],
      marker:
        got.reason === "not_covered"
          ? { code: BACKFILL_NONE, message: `Older history: Alpha Vantage has none (${got.message}).` }
          : { code: BACKFILL_WAIT, message: `Older history: will retry (${got.message}).` },
    };
  }
  const check = acceptBackfill(alphaVantagePeriods(got.statements), rows, currency);
  if (!check.rows.length) {
    return { rows: [], marker: { code: BACKFILL_NONE, message: `Older history from Alpha Vantage not used: ${check.reason}.` } };
  }
  return {
    rows: check.rows.map((p) => ({ symbol, kind: p.kind, end: p.end, trust: "single" as const, source: "alphavantage" as const, data: p.data })),
    marker: {
      code: BACKFILL_DONE,
      message: historyMessage(check.rows, check.overlap, check.notes ?? []),
    },
  };
}

function historyMessage(rows: { kind: string; end: string }[], matched: number, notes: string[]): string {
  const years = rows.filter((r) => r.kind === "A").length;
  const quarters = rows.length - years;
  const from = rows.reduce((min, r) => (r.end < min ? r.end : min), rows[0]?.end ?? "");
  const extra = notes.length ? ` ${notes.join("; ")}.` : "";
  return `Older history from Alpha Vantage: ${years} years and ${quarters} quarters back to ${from.slice(0, 4)} (agreed on ${matched} stored periods).${extra}`.slice(0, 600);
}

function statementsToBundle(symbol: string, s: StoreStatements, years = FUNDAMENTALS_HISTORY_YEARS): StockAnalysisBundle {
  const bundle: StockAnalysisBundle = {
    quote: { symbol, name: s.name, price: 0, change: 0, changesPercentage: 0 },
    income: s.income,
    cashFlow: s.cashFlow,
    balanceSheet: s.balanceSheet,
    historical: [],
    investor: emptyInvestorMetrics(s.currency),
    incomeQuarterly: s.incomeQuarterly,
    cashFlowQuarterly: s.cashFlowQuarterly,
    balanceSheetQuarterly: s.balanceSheetQuarterly,
    dividendQuarterly: s.dividendQuarterly,
    bank: s.bank,
  };
  sanitizeBundleDilutedShares(bundle);
  trimBundleToFundamentalsWindow(bundle, years);
  return bundle;
}

/**
 * Every stored period of a company as a bundle (statements only, reporting currency), for the
 * "all years" view. Null when the store has nothing for it.
 */
export async function loadFullHistory(symbolRaw: string): Promise<{ bundle: StockAnalysisBundle; currency: string } | null> {
  const symbol = symbolRaw.trim().toUpperCase();
  const [company, rows] = await Promise.all([readCompany(symbol), readPeriods(symbol)]);
  if (!company || rows.length === 0) return null;
  const currency = company.currency ?? "USD";
  const statements = rowsToStatements(symbol, company.name ?? symbol, currency, rows);
  return { bundle: statementsToBundle(symbol, statements, STORE_HISTORY_YEARS), currency };
}

/**
 * Announced quarters (see `releasePeriods`) are read since this deploy. A company checked
 * before it may be missing one, so it is looked at again right away, not 12 hours later.
 */
const RELEASE_QUARTERS_SINCE = Date.parse("2026-12-08T09:30:00Z");

/**
 * A new quarter should be out (reports come a few weeks after the quarter) but the next check
 * was planned further out than a day, as older builds did: look again twice a day meanwhile.
 */
export function overdueDue(
  c: Pick<CompanyRow, "latestQuarter" | "nextCheckAt" | "checkedAt">,
  now = Date.now(),
): boolean {
  if (!c.latestQuarter || !c.nextCheckAt) return false;
  const since = now - Date.parse(c.latestQuarter);
  if (!(since > (91 + 21) * DAY_MS && since < (91 + 81) * DAY_MS)) return false;
  if (Date.parse(c.nextCheckAt) - now <= DAY_MS) return false;
  if (c.checkedAt == null) return true;
  const checked = Date.parse(c.checkedAt);
  return checked < RELEASE_QUARTERS_SINCE || now - checked > DAY_MS / 2;
}

function checkDue(company: CompanyRow, now = Date.now()): boolean {
  if (company.version !== STORE_VERSION) return true;
  // Built before the whole history was collected: once, in the background.
  if (company.depth < HISTORY_DEPTH && company.periods > 0) return true;
  if (overdueDue(company, now)) return true;
  // Page views ask for short histories only; the rest is filled in by the queue, a few a day.
  if (!company.full && backfillDue(company, now)) return true;
  return company.nextCheckAt != null && Date.parse(company.nextCheckAt) <= now;
}

export type StoreLoad = {
  meta: StoreMeta;
  /** Set when the page can be served from the store alone. */
  bundle: StockAnalysisBundle | null;
  /** Stored periods, to lay over the regular pipeline's bundle when `bundle` is null. */
  statements: StoreStatements;
  /** Revenue by business line, when stored for this company. */
  segments: CompanySegments | null;
};

/**
 * What the store has for a page view, or null when it has nothing (the caller then uses the
 * regular pipeline alone). Never fetches prices. Companies of the universe are built on
 * their first view; any other company is stored by the caller after a successful load.
 */
export async function loadFromStore(
  symbolRaw: string,
  opts?: {
    /** Runs work after the response is sent (Next `after`); falls back to fire-and-forget. */
    schedule?: (work: () => Promise<void>) => void;
    /** Visitor pressed "refresh": look for a new report now instead of in the background. */
    checkNow?: boolean;
  },
): Promise<StoreLoad | null> {
  const symbol = symbolRaw.trim().toUpperCase();
  const background = (work: () => Promise<unknown>) => {
    const safe = async () => {
      try {
        await work();
      } catch (e) {
        console.warn(`[store] ${symbol} background work failed:`, e instanceof Error ? e.message : e);
      }
    };
    if (opts?.schedule) opts.schedule(safe);
    else void safe();
  };

  const since = pageSince();
  let [company, rows] = await Promise.all([readCompany(symbol), readPeriods(symbol, since), loadAlphaVantageKey()]);
  if (!company) {
    // Not in the universe: the caller stores it after the regular pipeline has shown that
    // the symbol is real (see ensureStored), so typos never reach the database.
    if (!isInUniverse(symbol)) return null;
    await buildCompany(symbol);
    [company, rows] = await Promise.all([readCompany(symbol), readPeriods(symbol, since)]);
  } else if (checkDue(company)) {
    if (opts?.checkNow) {
      await buildCompany(symbol).catch(() => null);
      [company, rows] = await Promise.all([readCompany(symbol), readPeriods(symbol, since)]);
    } else {
      background(() => buildCompany(symbol));
    }
  }
  if (!company || rows.length === 0) return null;
  if (company.profile !== "bank") {
    const c = company;
    background(() => refreshSegmentsIfDue(c));
  }

  const cov = storeCoverage(rows);
  const statements = rowsToStatements(symbol, company.name ?? symbol, company.currency ?? "USD", rows);
  const meta: StoreMeta = {
    status: company.status,
    mode: cov.full ? "store" : "overlay",
    latestQuarter: cov.latestQuarter,
    // The whole stored history, not only the recent years read for this view.
    periods: Math.max(company.periods, cov.total),
    verifiedPeriods: Math.max(company.verifiedPeriods, cov.verified),
    historyFrom: company.historyFrom,
    builtAt: company.builtAt,
    history: company.issues.find((i) => HISTORY_CODES.has(i.code))?.message ?? null,
  };
  const bundle = cov.full ? statementsToBundle(symbol, structuredClone(statements)) : null;
  // Only what the page draws; the bookkeeping of the reader stays in the database.
  const stored = company.segments;
  const segments: CompanySegments | null =
    stored && stored.names.length > 0 ? { names: stored.names, annual: stored.annual, quarterly: stored.quarterly } : null;
  if (bundle && segments) bundle.segments = segments;
  return { meta, bundle, statements, segments };
}

/** Store a company that is not stored yet (any company joins the store once it has been viewed). */
export async function ensureStored(symbolRaw: string): Promise<void> {
  const symbol = symbolRaw.trim().toUpperCase();
  if (await readCompany(symbol)) return;
  await buildCompany(symbol);
}

/* ------------------------------------------------------------------ */
/* Refresh queue                                                        */
/* ------------------------------------------------------------------ */

export type QueueRun = {
  processed: { symbol: string; result: string }[];
  /** Companies still waiting right now (not yet built, or due for a check). */
  remaining: number;
  ms: number;
};

/** Symbols to work on now: never-built universe companies first (largest first), then due checks. */
export function pickQueue(
  companies: (Pick<CompanyRow, "symbol" | "version" | "nextCheckAt"> &
    Partial<Pick<CompanyRow, "profile" | "full" | "periods" | "issues" | "latestQuarter" | "checkedAt" | "depth">>)[],
  now = Date.now(),
): string[] {
  const known = new Map(companies.map((c) => [c.symbol, c]));
  const missing = UNIVERSE.filter((u) => !known.has(u.s)).map((u) => u.s);
  const due = companies
    .filter(
      (c) =>
        c.version !== STORE_VERSION ||
        (c.nextCheckAt != null && Date.parse(c.nextCheckAt) <= now) ||
        overdueDue({ latestQuarter: c.latestQuarter ?? null, nextCheckAt: c.nextCheckAt, checkedAt: c.checkedAt ?? null }, now),
    )
    .sort((a, b) => Date.parse(a.nextCheckAt ?? "1970-01-01") - Date.parse(b.nextCheckAt ?? "1970-01-01"))
    .map((c) => c.symbol);
  // Companies waiting for older history (a few a day fit the free plan).
  const rank = new Map(UNIVERSE.map((u, i) => [u.s, i]));
  const dueSet = new Set(due);
  const backfill = companies
    .filter(
      (c) =>
        !dueSet.has(c.symbol) &&
        c.profile != null &&
        c.full != null &&
        c.periods != null &&
        c.issues != null &&
        backfillDue({ profile: c.profile, periods: c.periods, issues: c.issues, nextCheckAt: c.nextCheckAt }, now),
    )
    // Shortest stored histories first (the filings already reach back for most US companies), then the largest companies.
    .sort((a, b) => (a.periods ?? 0) - (b.periods ?? 0) || (rank.get(a.symbol) ?? 1e9) - (rank.get(b.symbol) ?? 1e9))
    .slice(0, HISTORY_PER_RUN)
    .map((c) => c.symbol);
  // Then the rest of the history: companies built before it was collected, largest first.
  const taken = new Set([...due, ...backfill]);
  const deepen = companies
    .filter((c) => !taken.has(c.symbol) && (c.depth ?? 0) < HISTORY_DEPTH && (c.periods ?? 1) > 0)
    .sort((a, b) => (rank.get(a.symbol) ?? 1e9) - (rank.get(b.symbol) ?? 1e9))
    .map((c) => c.symbol);
  return [...missing, ...due, ...backfill, ...deepen];
}

/**
 * Work through the queue for at most `budgetMs`, two companies at a time. Safe to call as
 * often as wanted: each company is only touched when it is due.
 */
export async function runQueue(budgetMs: number): Promise<QueueRun> {
  const started = Date.now();
  const [companies] = await Promise.all([listCompanies(), loadAlphaVantageKey()]);
  const known = new Set(companies.map((c) => c.symbol));
  const queue = pickQueue(companies);
  const processed: QueueRun["processed"] = [];
  let next = 0;
  const worker = async () => {
    while (next < queue.length && Date.now() - started < budgetMs) {
      const symbol = queue[next++];
      try {
        const out = await buildCompany(symbol);
        processed.push({ symbol, result: out.added > 0 ? `${out.status} +${out.added}` : out.status });
      } catch (e) {
        processed.push({ symbol, result: `error: ${e instanceof Error ? e.message.slice(0, 120) : "unknown"}` });
        // Do not let one broken company block the queue: look at it again tomorrow.
        const tomorrow = new Date(Date.now() + DAY_MS);
        await (known.has(symbol)
          ? postponeCompany(symbol, tomorrow)
          : saveCompanyState({
              symbol,
              name: null,
              currency: null,
              profile: "general",
              status: "failed",
              issues: [{ code: "build_error", message: "Build failed; it will be retried." }],
              latestQuarter: null,
              periods: 0,
              verifiedPeriods: 0,
              full: false,
              version: STORE_VERSION,
              nextCheckAt: tomorrow,
              built: false,
            })
        ).catch(() => undefined);
      }
    }
  };
  await Promise.all([worker(), worker()]);
  // Left-over time: read segment notes for the largest companies (several MB per filing).
  if (Date.now() - started < budgetMs - 8_000) {
    for (const company of await readCompanies(SEGMENT_SYMBOLS)) {
      const left = budgetMs - (Date.now() - started);
      if (left < 8_000) break;
      if (!segmentsDue(company)) continue;
      try {
        await refreshSegmentsIfDue(company, left - 5_000);
        processed.push({ symbol: company.symbol, result: "segments" });
      } catch (e) {
        processed.push({ symbol: company.symbol, result: `segments error: ${e instanceof Error ? e.message.slice(0, 80) : "unknown"}` });
      }
    }
  }
  return { processed, remaining: Math.max(0, queue.length - processed.length), ms: Date.now() - started };
}
