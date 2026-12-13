import type { BeforeSendEvent } from "@vercel/analytics/next";

/**
 * Signed-in pages can carry holdings, a watchlist, dividends, or a callback URL.
 * `/reads/new` and `/reads/<slug>/edit` are admin pages; the edit URL can name an unpublished article.
 * Page views on those paths are not sent to Vercel.
 */
const PRIVATE_PREFIXES = ["/portfolio", "/watchlist", "/dashboard", "/login", "/admin", "/api/portfolio", "/reads/new"];

/** `/reads/<slug>/edit`, including the `/reads/[slug]/edit` route template. */
function isReadEditorPath(path: string): boolean {
  return /^\/reads\/[^/]+\/edit$/.test(path);
}

/** Opaque ids. Public tickers and article slugs stay as they are. */
const ID_SEGMENT =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[0-9a-f]{16,}|[0-9]{6,})$/i;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function matchPath(pathname: string): string {
  const decoded = safeDecode(pathname.split("?")[0]?.split("#")[0] ?? pathname);
  const trimmed = decoded.length > 1 && decoded.endsWith("/") ? decoded.slice(0, -1) : decoded;
  return trimmed.toLowerCase();
}

export function isPrivateFinancialPath(pathname: string): boolean {
  const path = matchPath(pathname);
  if (PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return true;
  return isReadEditorPath(path);
}

/** Pathname with query, hash, and id segments removed. Null means do not track. */
export function redactPathname(pathname: string): string | null {
  const raw = pathname.split("?")[0]?.split("#")[0] ?? pathname;
  if (isPrivateFinancialPath(raw)) return null;
  const decoded = safeDecode(raw);
  if (!decoded.startsWith("/")) return null;
  const segments = decoded.split("/").map((segment) => {
    if (!segment) return segment;
    const value = safeDecode(segment);
    return ID_SEGMENT.test(value) ? ":id" : value;
  });
  let path = segments.join("/");
  if (!path.startsWith("/")) path = `/${path}`;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path || "/";
}

/** Absolute URL safe to send: same host, no query, no hash, no id segments. */
export function sanitizeTrackedUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw, "https://vrozex.com");
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const path = redactPathname(url.pathname);
  if (path == null) return null;
  url.pathname = path;
  url.search = "";
  url.hash = "";
  url.username = "";
  url.password = "";
  return url.toString();
}

export function sanitizeTrackedRoute(route: string): string | null {
  return redactPathname(route);
}

export function beforeSendAnalytics(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = sanitizeTrackedUrl(event.url);
  if (!url) return null;
  return { ...event, url };
}

export type SpeedInsightsBeforeSendEvent = {
  type: "vital";
  url: string;
  route?: string;
};

export function beforeSendSpeedInsights(event: SpeedInsightsBeforeSendEvent): SpeedInsightsBeforeSendEvent | null {
  const url = sanitizeTrackedUrl(event.url);
  if (!url) return null;
  if (event.route == null || event.route === "") return { ...event, url };
  const route = sanitizeTrackedRoute(event.route);
  if (!route) return null;
  return { ...event, url, route };
}
