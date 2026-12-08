/**
 * First line against scrapers and floods, checked on every request before the app runs.
 * - Known scrapers, AI-training crawlers and plain HTTP libraries are refused (search engines
 *   and link previews are let in to pages).
 * - The data API answers only the site's own pages: a browser marks its requests as same-origin
 *   (Sec-Fetch-Site) or sends the page as Referer; scripts calling the API directly do not.
 * - One address may make only so many requests a minute (per server instance, like the other
 *   limits), which stops a flood without touching normal use.
 * Network-level floods are absorbed by Vercel's own DDoS protection in front of all this.
 */

const BLOCKED_AGENTS =
  /(GPTBot|ChatGPT-User|OAI-SearchBot|CCBot|ClaudeBot|Claude-Web|anthropic-ai|Bytespider|PerplexityBot|Amazonbot|meta-externalagent|FacebookBot|cohere-ai|Diffbot|ImagesiftBot|Omgilibot|Timpibot|YouBot|AhrefsBot|SemrushBot|MJ12bot|DotBot|PetalBot|DataForSeoBot|BLEXBot|serpstatbot|MegaIndex|Barkrowler|ZoominfoBot|SeekportBot|scrapy|python-requests|python-urllib|python-httpx|aiohttp|httpx|Go-http-client|curl\/|Wget|libwww|lwp-trivial|Java\/|Apache-HttpClient|okhttp|node-fetch|axios|undici|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|colly|HTTrack|scrapinghub|Nutch)/i;

/** API paths called from outside the site's pages: sign-in callbacks, the scheduler, health checks, article images. */
const OPEN_API = /^\/api\/(auth|cron|health|reads\/image)(\/|$)/;

const API_PER_MINUTE = 300;
const PAGES_PER_MINUTE = 240;

export type GuardInput = {
  path: string;
  host: string;
  userAgent: string;
  secFetchSite: string | null;
  referer: string | null;
  origin: string | null;
  ip: string | null;
  prefetch: boolean;
};

export type GuardVerdict = { ok: true } | { ok: false; status: 403 | 429; reason: string; retryAfter?: number };

function sameHost(url: string | null, host: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).host === host;
  } catch {
    return false;
  }
}

const windows = new Map<string, { count: number; resetAt: number }>();

function overLimit(key: string, limit: number, now: number): number | null {
  if (windows.size > 20_000) for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  const w = windows.get(key);
  if (!w || w.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + 60_000 });
    return null;
  }
  w.count += 1;
  return w.count > limit ? Math.max(1, Math.ceil((w.resetAt - now) / 1000)) : null;
}

export function checkRequest(r: GuardInput, now = Date.now()): GuardVerdict {
  const api = r.path.startsWith("/api/");
  if (api && OPEN_API.test(r.path)) return { ok: true };
  if (!r.userAgent.trim()) return { ok: false, status: 403, reason: "no user agent" };
  if (BLOCKED_AGENTS.test(r.userAgent)) return { ok: false, status: 403, reason: "automated client" };
  if (api) {
    const site = r.secFetchSite;
    const fromSite = site === "same-origin" || site === "same-site" || sameHost(r.referer, r.host) || sameHost(r.origin, r.host);
    // A visitor opening an API address directly in the browser ("none") is fine too.
    if (!fromSite && site !== "none") return { ok: false, status: 403, reason: "not from the site" };
  }
  if (r.ip && !r.prefetch) {
    const wait = overLimit(`${api ? "api" : "page"}:${r.ip}`, api ? API_PER_MINUTE : PAGES_PER_MINUTE, now);
    if (wait != null) return { ok: false, status: 429, reason: "too many requests", retryAfter: wait };
  }
  return { ok: true };
}
