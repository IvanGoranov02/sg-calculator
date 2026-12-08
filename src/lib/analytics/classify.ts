/**
 * Pure helpers for site statistics: which part of the site a path belongs to, what kind of
 * device / browser a visit came from, and whether it is a bot. No network, no database.
 */

export type EventKind = "view" | "leave" | "feature";

/** One event as the browser sends it. */
export type IncomingEvent = {
  kind: EventKind;
  path: string;
  /** Feature name for kind "feature" (e.g. "watchlist.add"). */
  name?: string;
  /** Small extra facts (symbol, range, ...). */
  detail?: Record<string, string | number | boolean | null>;
  /** Time spent on the page, for kind "leave". */
  durationMs?: number;
  referrer?: string;
};

export const SECTIONS: Record<string, string> = {
  "": "home",
  dashboard: "dashboard",
  stock: "stock",
  "stock-analysis": "stock",
  compare: "compare",
  "dcf-calculator": "dcf",
  "dividend-calculator": "dividend-calculator",
  watchlist: "watchlist",
  portfolio: "portfolio",
  events: "events",
  calendar: "events",
  reads: "reads",
  login: "login",
};

/** Part of the site a path belongs to ("/stock/AAPL" → "stock"); unknown paths → "other". */
export function sectionOf(path: string): string {
  const first = path.split(/[?#]/)[0]!.split("/").filter(Boolean)[0] ?? "";
  return SECTIONS[first.toLowerCase()] ?? "other";
}

/** Ticker in a stock page path ("/stock/tsm" → "TSM"), else null. */
export function symbolOf(path: string): string | null {
  const m = /^\/stock\/([^/?#]+)/i.exec(path);
  if (!m) return null;
  const s = decodeURIComponent(m[1]!).trim().toUpperCase();
  return /^[A-Z0-9.\-^=]{1,15}$/.test(s) ? s : null;
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|uptime|curl|wget|python|axios|node-fetch|vercel/i;

export function isBot(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT.test(userAgent);
}

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return "desktop";
}

export function browserOf(ua: string): string {
  if (/edg\//i.test(ua)) return "Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/samsungbrowser/i.test(ua)) return "Samsung";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/chrome|crios/i.test(ua)) return "Chrome";
  if (/safari/i.test(ua)) return "Safari";
  return "Other";
}

export function osOf(ua: string): string {
  if (/windows/i.test(ua)) return "Windows";
  if (/iphone|ipad|ios/i.test(ua)) return "iOS";
  if (/android/i.test(ua)) return "Android";
  if (/mac os/i.test(ua)) return "macOS";
  if (/linux/i.test(ua)) return "Linux";
  return "Other";
}

/** Host of an outside referrer; own-site and empty referrers → null ("direct"). */
export function referrerHost(referrer: string | undefined, ownHost: string | null): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || (ownHost && host === ownHost.replace(/^www\./, "").toLowerCase())) return null;
    return host.slice(0, 100);
  } catch {
    return null;
  }
}

const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/i;

/** Drops anything malformed or oversized; returns at most 25 clean events. */
export function cleanEvents(raw: unknown): IncomingEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: IncomingEvent[] = [];
  for (const e of raw.slice(0, 25)) {
    if (!e || typeof e !== "object") continue;
    const r = e as Record<string, unknown>;
    const kind = r.kind;
    if (kind !== "view" && kind !== "leave" && kind !== "feature") continue;
    if (typeof r.path !== "string" || !r.path.startsWith("/")) continue;
    const path = r.path.split("#")[0]!.slice(0, 200);
    if (path.startsWith("/admin") || path.startsWith("/api")) continue;
    const ev: IncomingEvent = { kind, path };
    if (kind === "feature") {
      if (typeof r.name !== "string" || !NAME.test(r.name)) continue;
      ev.name = r.name;
    }
    if (r.detail && typeof r.detail === "object" && !Array.isArray(r.detail)) {
      const d: Record<string, string | number | boolean | null> = {};
      for (const [k, v] of Object.entries(r.detail as Record<string, unknown>).slice(0, 8)) {
        if (!NAME.test(k)) continue;
        if (typeof v === "string") d[k] = v.slice(0, 80);
        else if ((typeof v === "number" && Number.isFinite(v)) || typeof v === "boolean" || v === null) d[k] = v;
      }
      if (Object.keys(d).length) ev.detail = d;
    }
    if (kind === "leave") {
      const ms = Number(r.durationMs);
      // Longer than 2 hours on one page is a forgotten tab, not reading time.
      if (!Number.isFinite(ms) || ms < 0) continue;
      ev.durationMs = Math.min(Math.round(ms), 2 * 3_600_000);
    }
    if (typeof r.referrer === "string") ev.referrer = r.referrer.slice(0, 300);
    out.push(ev);
  }
  return out;
}

/** Random-looking ids made by the browser; anything else is refused. */
export function validId(v: unknown): v is string {
  return typeof v === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(v);
}
