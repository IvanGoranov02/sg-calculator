/** Canonical production origin. Preview hosts still serve the app. */
export const CANONICAL_SITE_ORIGIN = "https://vrozex.com";

/** Previous production host. It keeps serving the app; it is not the canonical origin. */
export const LEGACY_VERCEL_HOST = "sg-calculator-seven.vercel.app";

/**
 * Origin used for metadata, sitemap, and Open Graph URLs.
 * `NEXT_PUBLIC_SITE_URL` overrides it, except when that value is still the old Vercel host.
 */
export function canonicalSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return CANONICAL_SITE_ORIGIN;
  try {
    const url = new URL(raw);
    if (url.hostname === LEGACY_VERCEL_HOST) return CANONICAL_SITE_ORIGIN;
    if (url.protocol !== "https:" && url.protocol !== "http:") return CANONICAL_SITE_ORIGIN;
    return url.origin;
  } catch {
    return CANONICAL_SITE_ORIGIN;
  }
}

/**
 * `www.vrozex.com` is an alias of the apex domain. Other hosts, including the old
 * Vercel URL, are left alone so existing links and OAuth callbacks keep working.
 * Auth callbacks are not redirected: the provider posts back to the host it was given.
 */
export function wwwApexRedirect(hostHeader: string | null, requestUrl: URL): URL | null {
  if (requestUrl.pathname.startsWith("/api/auth")) return null;
  const host = (hostHeader ?? "").trim().toLowerCase();
  const hostname = host.startsWith("[") ? host : host.replace(/:\d+$/, "");
  if (hostname !== "www.vrozex.com") return null;
  const dest = new URL(requestUrl.toString());
  dest.protocol = "https:";
  dest.hostname = "vrozex.com";
  dest.port = "";
  return dest;
}

/** Search Console HTML-tag token. Empty when the env var is unset. */
const GOOGLE_SITE_VERIFICATION = /^[A-Za-z0-9_-]{8,200}$/;

/**
 * Token for `<meta name="google-site-verification">`.
 * Accepts the content value or the whole meta tag from Search Console.
 * Returns undefined when unset or not a token, so no tag is rendered.
 */
export function googleSiteVerification(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
  if (!raw) return undefined;
  const fromTag = raw.match(/content\s*=\s*["']([^"']+)["']/i)?.[1]?.trim();
  const value = fromTag || raw;
  return GOOGLE_SITE_VERIFICATION.test(value) ? value : undefined;
}
