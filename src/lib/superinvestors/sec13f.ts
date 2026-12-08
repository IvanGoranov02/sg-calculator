/**
 * 13F holdings reports from SEC EDGAR (free, no key). Since mid-2013 the holdings come as an
 * XML information table; before that as a plain-text (sometimes HTML) table, read here only when
 * the rows add up to the total the filer states on the summary page, so a misread table is
 * never stored. Values are US dollars: filings before 3 January 2023 report thousands.
 */

export type PutCall = "PUT" | "CALL" | null;

/** One holding: CUSIP, issuer name, class, value in USD, shares (or principal), SH/PRN, option side. */
export type Position = { c: string; n: string; k: string; v: number; s: number; t: "SH" | "PRN"; p: PutCall };

export type Amendment = "RESTATEMENT" | "NEW HOLDINGS" | null;

export type FilingRef = {
  cik: string;
  accession: string;
  form: "13F-HR" | "13F-HR/A";
  filedAt: string;
  period: string;
  primaryDocument: string;
};

export type ParsedFiling =
  | { ok: true; positions: Position[]; amendment: Amendment; note: string | null }
  | { ok: false; reason: string };

/** Raised when parsing rules change, so filings that failed before are read again. */
export const PARSER_VERSION = 1;

/** Filings from this day on report values in whole dollars instead of thousands. */
const DOLLAR_VALUES_FROM = "2023-01-03";

// ---------------------------------------------------------------- parsing (pure)

/** CUSIP with a correct check digit (the last character). */
export function validCusip(c: string): boolean {
  if (!/^[0-9A-Z*@#]{8}[0-9]$/.test(c) || !/[0-9]/.test(c.slice(0, 8))) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const ch = c[i]!;
    let v = /[0-9]/.test(ch) ? Number(ch) : /[A-Z]/.test(ch) ? ch.charCodeAt(0) - 55 : ch === "*" ? 36 : ch === "@" ? 37 : 38;
    if (i % 2 === 1) v *= 2;
    sum += Math.floor(v / 10) + (v % 10);
  }
  return (10 - (sum % 10)) % 10 === Number(c[8]);
}

const num = (s: string | null | undefined) => {
  const n = Number(String(s ?? "").replace(/[,$\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)));
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`, "i"));
  return m ? decodeEntities(m[1]!.trim()) : null;
}

type RawRow = { c: string; n: string; k: string; v: number; s: number; t: "SH" | "PRN"; p: PutCall };

const putCallOf = (s: string | null | undefined): PutCall => {
  const u = (s ?? "").trim().toUpperCase();
  return u === "PUT" ? "PUT" : u === "CALL" ? "CALL" : null;
};

/** Rows of an XML information table, values as written (dollars or thousands). */
export function parseInfoTableXml(xml: string): RawRow[] {
  const rows: RawRow[] = [];
  const re = /<(?:\w+:)?infoTable(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?infoTable>/gi;
  for (const m of xml.matchAll(re)) {
    const b = m[1]!;
    const c = (tag(b, "cusip") ?? "").toUpperCase().replace(/[\s-]/g, "");
    const v = num(tag(b, "value"));
    const s = num(tag(b, "sshPrnamt"));
    if (!c || !Number.isFinite(v) || !Number.isFinite(s)) continue;
    rows.push({
      c,
      n: tag(b, "nameOfIssuer") ?? c,
      k: tag(b, "titleOfClass") ?? "",
      v,
      s,
      t: (tag(b, "sshPrnamtType") ?? "SH").toUpperCase() === "PRN" ? "PRN" : "SH",
      p: putCallOf(tag(b, "putCall")),
    });
  }
  return rows;
}

/** What the cover page of an XML filing says about it. */
export function parseCoverXml(xml: string): { amendment: Amendment; total: number | null; entries: number | null } {
  const isAmendment = (tag(xml, "isAmendment") ?? "").toLowerCase() === "true";
  const type = (tag(xml, "amendmentType") ?? "").toUpperCase();
  const total = num(tag(xml, "tableValueTotal"));
  const entries = num(tag(xml, "tableEntryTotal"));
  return {
    amendment: !isAmendment ? null : type.includes("RESTATEMENT") ? "RESTATEMENT" : type.includes("NEW HOLDINGS") ? "NEW HOLDINGS" : null,
    total: Number.isFinite(total) ? total : null,
    entries: Number.isFinite(entries) ? entries : null,
  };
}

/** Plain text of a filing that may be HTML: one table row per line. */
function textOf(doc: string): string {
  if (!/<(table|tr|td|div|p)\b/i.test(doc)) return doc;
  return decodeEntities(
    doc
      .replace(/<\/(tr|p|div|br)>|<br\s*\/?>/gi, "\n")
      .replace(/<\/t[dh]>/gi, "   ")
      .replace(/<[^>]+>/g, " "),
  );
}

const CLASS_TAIL =
  /\s+(COM(MON)?(\s+(STK|STOCK|NEW|SHS|PAR.*))?|CL(ASS)?\s*[A-C](\s+COM)?|SHS?(\s+\w+)?|(SPONSORED\s+|SPON\s+)?ADR.*|PFD.*|UNIT.*|NOTE.*|ORD.*|CAP\s+STK.*|DEBT.*|SH\s+BEN\s+INT)\s*$/i;

/**
 * Rows of a plain-text information table. A row is a line with a valid CUSIP followed by the
 * value and the share count; the issuer name may run over the lines above it.
 */
export function parseInfoTableText(doc: string): { rows: RawRow[]; total: number | null; entries: number | null; amendment: Amendment } {
  const text = textOf(doc);
  const lines = text.split(/\r?\n/);
  const rows: RawRow[] = [];
  const cusipRe = /(?<![0-9A-Z])([0-9A-Z]{6})[ -]{0,2}([0-9A-Z]{2})[ -]{0,2}([0-9A-Z])(?![0-9A-Z])/g;
  let carry: string[] = [];
  // Where the value column of the last row ends: a line with only a value and a share count
  // ending there is another lot of the same security (older tables list it once per manager).
  let last: { row: RawRow; valueEnd: number } | null = null;
  for (const raw of lines) {
    const line = raw.replace(/\t/g, "  ");
    let hit: RawRow | null = null;
    let valueEnd = -1;
    const upper = line.toUpperCase();
    const candidates = [
      ...[...upper.matchAll(cusipRe)].map((m) => ({ c: m[1]! + m[2]! + m[3]!, index: m.index!, len: m[0].length, padded: false })),
      // Some filers drop the leading zero ("75887109" for 075887109).
      ...[...upper.matchAll(/(?<![0-9A-Z.])([0-9][0-9A-Z]{7})(?![0-9A-Z])/g)].map((m) => ({ c: `0${m[1]}`, index: m.index!, len: m[0].length, padded: true })),
    ].sort((a, b) => a.index - b.index);
    for (const m of candidates) {
      const c = m.c;
      // Option lines often carry a CUSIP without a valid check digit; the row shape (value and
      // shares right after it) and the total check below keep stray numbers out.
      if (!validCusip(c) && (m.padded || !(/[0-9]$/.test(c) && /^[0-9]{3}/.test(c)))) continue;
      const after = line.slice(m.index + m.len);
      const nums = after.match(/^\s+\$?\s*([\d,]+(?:\.\d+)?)\s+\$?\s*([\d,]+)\b(.*)$/);
      if (!nums) continue;
      const v = num(nums[1]);
      const s = num(nums[2]);
      if (!Number.isFinite(v) || !Number.isFinite(s)) continue;
      const rest = nums[3] ?? "";
      const before = line.slice(0, m.index).trim();
      valueEnd = m.index + m.len + nums[0].indexOf(nums[1]!) + nums[1]!.length;
      const name = [...carry, before].join(" ").replace(/\s+/g, " ").trim();
      const cls = name.match(CLASS_TAIL)?.[0]?.trim() ?? "";
      hit = {
        c,
        n: (cls ? name.slice(0, name.length - cls.length) : name).trim() || c,
        k: cls,
        v,
        s,
        t: /\bPRN\b/i.test(rest) ? "PRN" : "SH",
        p: /\bPUT\b/i.test(rest) ? "PUT" : /\bCALL\b/i.test(rest) ? "CALL" : null,
      };
      break;
    }
    if (hit) {
      rows.push(hit);
      last = { row: hit, valueEnd };
      carry = [];
      continue;
    }
    const lot = last ? line.match(/^(\s+\$?\s*)([\d,]+(?:\.\d+)?)\s+\$?\s*([\d,]+)\b(.*)$/) : null;
    if (last && lot && Math.abs(lot[1]!.length + lot[2]!.length - last.valueEnd) <= 3) {
      const v = num(lot[2]);
      const sh = num(lot[3]);
      if (Number.isFinite(v) && Number.isFinite(sh)) {
        const rest = lot[4] ?? "";
        rows.push({
          ...last.row,
          v,
          s: sh,
          t: /\bPRN\b/i.test(rest) ? "PRN" : last.row.t,
          p: /\bPUT\b/i.test(rest) ? "PUT" : /\bCALL\b/i.test(rest) ? "CALL" : last.row.p,
        });
        continue;
      }
    }
    {
      const t = line.trim();
      // Name lines carry no long numbers; anything else ends the run of name lines.
      carry = t && /[A-Za-z]{2}/.test(t) && !/\d{3}/.test(t) && !t.includes(":") && t.length < 60 && !/^[-=_<]/.test(t) ? [...carry, t].slice(-3) : [];
    }
  }
  const total = text.match(/Information\s+Table\s+Value\s+Total[^\d$]*\$?\s*([\d,]+(?:\.\d+)?)/i);
  const entries = text.match(/Information\s+Table\s+Entry\s+Total[^\d]*([\d,]+)/i);
  const amendment: Amendment = /\[\s*X\s*\]\s*is\s+a\s+restatement/i.test(text)
    ? "RESTATEMENT"
    : /\[\s*X\s*\]\s*adds\s+new\s+holdings/i.test(text)
      ? "NEW HOLDINGS"
      : null;
  return {
    rows,
    total: total ? num(total[1]) : null,
    entries: entries ? num(entries[1]) : null,
    amendment,
  };
}

const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

/**
 * Rows to dollars, one line per security (a filer lists a holding once per sub-manager; they are
 * added up). The unit follows the filing date, unless the prices it implies show the filer used
 * the other one.
 */
export function toPositions(rows: RawRow[], filedAt: string): { positions: Position[]; factor: number } {
  let factor = filedAt >= DOLLAR_VALUES_FROM ? 1 : 1000;
  const prices = rows.filter((r) => r.t === "SH" && r.s > 0 && r.v > 0).map((r) => (r.v * factor) / r.s);
  const mid = median(prices);
  if (prices.length >= 3 && Number.isFinite(mid)) {
    if (mid < 0.2) factor *= 1000;
    else if (mid > 20_000) factor /= 1000;
  }
  const byKey = new Map<string, Position>();
  for (const r of rows) {
    const key = `${r.c}|${r.p ?? ""}|${r.t}`;
    const have = byKey.get(key);
    if (have) {
      have.v += r.v * factor;
      have.s += r.s;
    } else {
      byKey.set(key, { c: r.c, n: r.n, k: r.k, v: r.v * factor, s: r.s, t: r.t, p: r.p });
    }
  }
  return { positions: [...byKey.values()].sort((a, b) => b.v - a.v), factor };
}

/** A text table is kept only when its rows add up to the stated total. */
export function checkTextTotals(rows: RawRow[], total: number | null): string | null {
  if (!rows.length) return "no holdings rows found";
  if (total == null || !(total > 0)) return "no stated total to check the rows against";
  const sum = rows.reduce((a, r) => a + r.v, 0);
  // Some filers state the total in dollars while the rows are in thousands.
  const off = Math.min(Math.abs(sum - total) / total, Math.abs(sum * 1000 - total) / total);
  return off <= 0.005 ? null : `rows add up to ${Math.round(sum)}, the filing states ${Math.round(total)}`;
}

// ---------------------------------------------------------------- fetching

const SEC_GAP_MS = 130;
let nextSecAt = 0;

function userAgent(): string {
  return process.env.SEC_EDGAR_USER_AGENT?.trim() || "StockGauge/0.1 (contact@stockgauge.app)";
}

/** Requests to the SEC, spaced to stay under its 10 per second; one retry when throttled. */
async function secGet(url: string): Promise<Response | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const wait = nextSecAt - Date.now();
    nextSecAt = Math.max(Date.now(), nextSecAt) + SEC_GAP_MS;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": userAgent(), "Accept-Encoding": "gzip, deflate" },
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      });
      if (res.status === 429 || res.status === 503) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return res;
    } catch {
      if (attempt === 1) return null;
    }
  }
  return null;
}

type SubmissionCols = {
  accessionNumber?: string[];
  form?: string[];
  filingDate?: string[];
  reportDate?: string[];
  primaryDocument?: string[];
};

function refsFrom(cik: string, cols: SubmissionCols): FilingRef[] {
  const out: FilingRef[] = [];
  const n = cols.form?.length ?? 0;
  for (let i = 0; i < n; i++) {
    const form = cols.form![i];
    if (form !== "13F-HR" && form !== "13F-HR/A") continue;
    const period = cols.reportDate?.[i] ?? "";
    const accession = cols.accessionNumber?.[i] ?? "";
    if (!accession || !/^\d{4}-\d{2}-\d{2}$/.test(period)) continue;
    out.push({ cik, accession, form, filedAt: cols.filingDate?.[i] ?? "", period, primaryDocument: cols.primaryDocument?.[i] ?? "" });
  }
  return out;
}

/** Every 13F holdings report (and amendment) a filer has made, from its EDGAR filing list. */
export async function listFilings(cik: string): Promise<FilingRef[]> {
  const padded = cik.padStart(10, "0");
  const res = await secGet(`https://data.sec.gov/submissions/CIK${padded}.json`);
  if (!res?.ok) throw new Error(`SEC filing list for ${cik}: ${res?.status ?? "no answer"}`);
  const j = (await res.json()) as { filings?: { recent?: SubmissionCols; files?: { name: string }[] } };
  const out = refsFrom(cik, j.filings?.recent ?? {});
  for (const f of j.filings?.files ?? []) {
    const more = await secGet(`https://data.sec.gov/submissions/${f.name}`);
    if (!more?.ok) throw new Error(`SEC older filing list for ${cik}: ${more?.status ?? "no answer"}`);
    out.push(...refsFrom(cik, (await more.json()) as SubmissionCols));
  }
  return out;
}

const folder = (ref: FilingRef) => `https://www.sec.gov/Archives/edgar/data/${Number(ref.cik)}/${ref.accession.replace(/-/g, "")}`;

/** Reads one filing's holdings. */
export async function fetchFiling(ref: FilingRef): Promise<ParsedFiling> {
  const xmlEra = /primary_doc\.xml$/i.test(ref.primaryDocument);
  if (xmlEra) {
    const idx = await secGet(`${folder(ref)}/index.json`);
    if (!idx?.ok) return { ok: false, reason: `filing index: ${idx?.status ?? "no answer"}` };
    const items = ((await idx.json()) as { directory?: { item?: { name: string; size?: string }[] } }).directory?.item ?? [];
    const tables = items
      .filter((i) => /\.xml$/i.test(i.name) && !/primary_doc\.xml$/i.test(i.name))
      .sort((a, b) => Number(b.size || 0) - Number(a.size || 0));
    const coverRes = await secGet(`${folder(ref)}/primary_doc.xml`);
    const cover = coverRes?.ok ? parseCoverXml(await coverRes.text()) : { amendment: null, total: null, entries: null };
    if (!tables.length) {
      // A report whose every holding is confidential has no table.
      if (cover.entries === 0) return { ok: true, positions: [], amendment: cover.amendment, note: null };
      return { ok: false, reason: "no information table in the filing" };
    }
    const tRes = await secGet(`${folder(ref)}/${tables[0]!.name}`);
    if (!tRes?.ok) return { ok: false, reason: `information table: ${tRes?.status ?? "no answer"}` };
    const rows = parseInfoTableXml(await tRes.text());
    if (!rows.length && (cover.entries ?? 0) > 0) return { ok: false, reason: "information table could not be read" };
    const { positions } = toPositions(rows, ref.filedAt);
    let note: string | null = null;
    if (cover.total && rows.length) {
      const sum = rows.reduce((a, r) => a + r.v, 0);
      if (Math.abs(sum - cover.total) / cover.total > 0.01) note = `rows add up to ${Math.round(sum)}, the cover states ${Math.round(cover.total)}`;
    }
    return { ok: true, positions, amendment: ref.form === "13F-HR/A" ? cover.amendment : null, note };
  }
  const res = await secGet(`https://www.sec.gov/Archives/edgar/data/${Number(ref.cik)}/${ref.accession}.txt`);
  if (!res?.ok) return { ok: false, reason: `filing text: ${res?.status ?? "no answer"}` };
  const parsed = parseInfoTableText(await res.text());
  const problem = checkTextTotals(parsed.rows, parsed.total);
  if (problem) {
    // An amendment that only restates the cover (no table) is fine to skip.
    return { ok: false, reason: problem };
  }
  const { positions } = toPositions(parsed.rows, ref.filedAt);
  return { ok: true, positions, amendment: ref.form === "13F-HR/A" ? parsed.amendment : null, note: null };
}

// ---------------------------------------------------------------- tickers

/** Yahoo-style tickers for CUSIPs, from OpenFIGI (free; an OPENFIGI_API_KEY raises its limits). */
export async function mapCusips(cusips: string[]): Promise<Map<string, { ticker: string | null; name: string | null }>> {
  const out = new Map<string, { ticker: string | null; name: string | null }>();
  if (!cusips.length) return out;
  const key = process.env.OPENFIGI_API_KEY?.trim();
  const res = await fetch("https://api.openfigi.com/v3/mapping", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { "X-OPENFIGI-APIKEY": key } : {}) },
    body: JSON.stringify(cusips.map((c) => ({ idType: "ID_CUSIP", idValue: c, exchCode: "US" }))),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (res.status === 429) throw new Error("OpenFIGI limit");
  if (!res.ok) throw new Error(`OpenFIGI ${res.status}`);
  const j = (await res.json()) as { data?: { ticker?: string; name?: string; marketSector?: string; securityType?: string }[]; warning?: string }[];
  cusips.forEach((c, i) => {
    const hits = j[i]?.data ?? [];
    const best = hits.find((h) => h.marketSector === "Equity") ?? hits[0];
    const ticker = best?.ticker ? best.ticker.trim().toUpperCase().replace(/\//g, "-").replace(/\s+/g, "-") : null;
    out.set(c, { ticker, name: best?.name?.trim() || null });
  });
  return out;
}

/** CUSIPs per OpenFIGI request without / with a key. */
export const FIGI_BATCH = process.env.OPENFIGI_API_KEY?.trim() ? 100 : 10;
