import type { Amendment, Position } from "@/lib/superinvestors/sec13f";

/** A stored 13F filing with the holdings it lists. */
export type StoredFiling = {
  accession: string;
  cik: string;
  form: "13F-HR" | "13F-HR/A";
  period: string;
  filedAt: string;
  amendment: Amendment;
  positions: Position[];
};

export type ChangeKind = "new" | "add" | "reduce" | "sold" | "split";

/** How one holding moved between two reported quarters. */
export type Change = {
  c: string;
  n: string;
  p: Position["p"];
  kind: ChangeKind;
  /** Shares now and before. */
  s: number;
  ps: number;
  /** Value now and before (USD, at each quarter's end). */
  v: number;
  pv: number;
  /** A split between the two quarters (new shares per old one); `ps` is before it. */
  split?: number;
};

/** One quarter of a portfolio, as reported (amendments applied). */
export type PortfolioPeriod = {
  period: string;
  cik: string;
  /** When the quarter was first reported, and the last amendment to it. */
  filedAt: string;
  amendedAt: string | null;
  accessions: string[];
  total: number;
  holdings: Position[];
  /** The quarter it is compared with (the previous one reported), and what changed since. */
  previous: string | null;
  changes: Change[];
};

const keyOf = (p: { c: string; p: Position["p"]; t?: Position["t"] }) => `${p.c}|${p.p ?? ""}|${p.t ?? "SH"}`;

function mergeInto(base: Map<string, Position>, add: Position[]) {
  for (const p of add) {
    const k = keyOf(p);
    const have = base.get(k);
    if (have) base.set(k, { ...have, v: have.v + p.v, s: have.s + p.s });
    else base.set(k, { ...p });
  }
}

/** Split ratios (new shares per old one), reverse splits included. */
const SPLIT_FACTORS = [2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50].flatMap((f) => [f, 1 / f]);

/**
 * The split between two quarters, if the holding shows one: the share count moved by about a
 * split ratio (some shares may also have been traded) and the price per share moved by about
 * its inverse (allowing for the market's move over a quarter). Null when there was none.
 */
export function splitFactor(s: number, ps: number, v: number, pv: number): number | null {
  if (!(s > 0 && ps > 0 && v > 0 && pv > 0)) return null;
  const shareRatio = s / ps;
  const priceRatio = pv / ps / (v / s);
  for (const k of SPLIT_FACTORS) {
    const sharesOff = shareRatio / k;
    const priceOff = priceRatio / k;
    if (sharesOff > 0.85 && sharesOff < 1.15 && priceOff > 0.65 && priceOff < 1.5) return k;
  }
  return null;
}

/** What changed from one quarter to the next, largest trades first. */
export function diffHoldings(now: Position[], before: Position[]): Change[] {
  const a = new Map(now.map((p) => [keyOf(p), p]));
  const b = new Map(before.map((p) => [keyOf(p), p]));
  const out: Change[] = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(k);
    const y = b.get(k);
    const s = x?.s ?? 0;
    const ps = y?.s ?? 0;
    if (s === ps) continue;
    const v = x?.v ?? 0;
    const pv = y?.v ?? 0;
    const split = x?.t === "PRN" ? null : splitFactor(s, ps, v, pv);
    const before = ps * (split ?? 1);
    // After a split, only the shares beyond the split count are a trade.
    const kind: ChangeKind =
      ps === 0 ? "new" : s === 0 ? "sold" : split && Math.abs(s - before) / before < 0.005 ? "split" : s > before ? "add" : "reduce";
    out.push({ c: (x ?? y)!.c, n: (x ?? y)!.n, p: (x ?? y)!.p, kind, s, ps, v, pv, ...(split ? { split } : {}) });
  }
  return out.sort((x, y) => Math.abs(tradedValue(y)) - Math.abs(tradedValue(x)));
}

/** Shares bought (+) or sold (−) since the previous quarter, counted in today's shares. */
export function tradedShares(ch: Change): number {
  return ch.s - ch.ps * (ch.split ?? 1);
}

/** Shares traded times the quarter-end price: the closest to the money moved that a 13F allows. */
export function tradedValue(ch: Change): number {
  if (ch.kind === "split") return 0;
  const px = ch.s > 0 ? ch.v / ch.s : ch.ps > 0 ? ch.pv / ch.ps : 0;
  return tradedShares(ch) * px;
}

/**
 * Every reported quarter of one investor. Amendments are applied in filing order: a restatement
 * replaces the quarter, a "new holdings" amendment adds the positions held back earlier (for
 * example a stake kept confidential while it was being bought). When two filers report the same
 * quarter, only the later one in `ciks` is used.
 */
export function buildPortfolio(ciks: string[], filings: StoredFiling[]): PortfolioPeriod[] {
  const byPeriod = new Map<string, StoredFiling[]>();
  for (const f of filings) byPeriod.set(f.period, [...(byPeriod.get(f.period) ?? []), f]);
  const periods: Omit<PortfolioPeriod, "previous" | "changes">[] = [];
  for (const [period, list] of byPeriod) {
    const cik = [...ciks].reverse().find((c) => list.some((f) => f.cik === c && (f.form === "13F-HR" || f.amendment === "RESTATEMENT")));
    if (!cik) continue;
    const mine = list.filter((f) => f.cik === cik).sort((x, y) => x.filedAt.localeCompare(y.filedAt) || x.accession.localeCompare(y.accession));
    let state: Map<string, Position> | null = null;
    let filedAt = "";
    let amendedAt: string | null = null;
    const used: string[] = [];
    const early: Position[] = [];
    for (const f of mine) {
      if (f.form === "13F-HR" || f.amendment === "RESTATEMENT") {
        state = new Map();
        mergeInto(state, f.positions);
        if (f.form === "13F-HR" && !filedAt) filedAt = f.filedAt;
        else amendedAt = f.filedAt;
        used.length = 0;
        used.push(f.accession);
        if (early.length) mergeInto(state, early.splice(0));
      } else if (state) {
        mergeInto(state, f.positions);
        amendedAt = f.filedAt;
        used.push(f.accession);
      } else {
        early.push(...f.positions);
      }
    }
    if (!state) continue;
    const holdings = [...state.values()].sort((x, y) => y.v - x.v);
    periods.push({
      period,
      cik,
      filedAt: filedAt || amendedAt || "",
      amendedAt: filedAt ? amendedAt : null,
      accessions: [...used],
      total: holdings.reduce((a, h) => a + h.v, 0),
      holdings,
    });
  }
  periods.sort((x, y) => x.period.localeCompare(y.period));
  return periods.map((p, i) => {
    const prev = i > 0 ? periods[i - 1]! : null;
    return { ...p, previous: prev?.period ?? null, changes: prev ? diffHoldings(p.holdings, prev.holdings) : [] };
  });
}

/** An investor's estimated cost of a holding, built from the quarters it was bought and sold in. */
export type CostBasis = {
  shares: number;
  /** Average price paid per share (today's share count, so splits do not distort it). */
  avgCost: number;
  /** Quarter of the first purchase on record. */
  since: string;
  /** Held already in the first stored quarter: its cost there is that quarter's end price. */
  fromStart: boolean;
};

export type LastTrade = { period: string; change: Change };

/**
 * Average cost and last trade of every stock position, quarter by quarter. A 13F report gives no
 * purchase prices, so each purchase is valued at the price at the end of its quarter (the value
 * reported divided by the shares); a sale lowers the shares, not the average. An estimate, the
 * same one sites built on 13F data use.
 */
export function estimateCostBasis(
  first: { period: string; holdings: Position[] } | null,
  periods: { period: string; changes: Change[] }[],
): { basis: Map<string, CostBasis>; last: Map<string, LastTrade> } {
  const state = new Map<string, { shares: number; cost: number; since: string; fromStart: boolean }>();
  const last = new Map<string, LastTrade>();
  if (first) {
    for (const h of first.holdings) {
      if (h.p || h.t !== "SH" || !(h.s > 0)) continue;
      const have = state.get(h.c);
      state.set(h.c, { shares: (have?.shares ?? 0) + h.s, cost: (have?.cost ?? 0) + h.v, since: first.period, fromStart: true });
    }
  }
  const ordered = [...periods].filter((p) => !first || p.period > first.period).sort((a, b) => a.period.localeCompare(b.period));
  for (const p of ordered) {
    for (const ch of p.changes) {
      if (ch.p) continue;
      if (ch.kind !== "split") last.set(ch.c, { period: p.period, change: ch });
      const price = ch.s > 0 ? ch.v / ch.s : 0;
      let st = state.get(ch.c);
      if (ch.kind === "sold") {
        state.delete(ch.c);
        continue;
      }
      if (ch.kind === "new" || !st) {
        state.set(ch.c, { shares: ch.s, cost: ch.v, since: p.period, fromStart: false });
        continue;
      }
      if (ch.split) st = { ...st, shares: st.shares * ch.split };
      const traded = ch.s - st.shares;
      if (traded > 0) st = { ...st, cost: st.cost + traded * price, shares: ch.s };
      else if (traded < 0 && st.shares > 0) st = { ...st, cost: st.cost * (ch.s / st.shares), shares: ch.s };
      state.set(ch.c, st);
    }
  }
  const basis = new Map<string, CostBasis>();
  for (const [c, st] of state) if (st.shares > 0) basis.set(c, { shares: st.shares, avgCost: st.cost / st.shares, since: st.since, fromStart: st.fromStart });
  return { basis, last };
}
