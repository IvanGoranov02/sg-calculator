/** "2026-09-30" → "Q3 2026". */
export function quarterLabel(period: string): string {
  const m = Number(period.slice(5, 7));
  return `Q${Math.min(4, Math.max(1, Math.ceil(m / 3)))} ${period.slice(0, 4)}`;
}

export function money(n: number, bg: boolean): string {
  return new Intl.NumberFormat(bg ? "bg-BG" : "en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: n >= 1e9 ? 2 : 1,
  }).format(n);
}

export function price(n: number, bg: boolean): string {
  return new Intl.NumberFormat(bg ? "bg-BG" : "en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);
}

export function count(n: number, bg: boolean): string {
  return new Intl.NumberFormat(bg ? "bg-BG" : "en-US", { maximumFractionDigits: 0 }).format(n);
}

export function pct(n: number, digits = 1): string {
  return `${(n * 100).toFixed(digits)}%`;
}

export function day(iso: string, bg: boolean): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return d.toLocaleDateString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** The SEC page of a filing. */
export function filingUrl(cik: string, accession: string): string {
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replace(/-/g, "")}/${accession}-index.htm`;
}
