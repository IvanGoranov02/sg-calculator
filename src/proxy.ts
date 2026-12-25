import { NextResponse, type NextRequest } from "next/server";

import { checkRequest } from "@/lib/botGuard";
import { wwwApexRedirect } from "@/lib/site";

/** Vercel serves Web Analytics and Speed Insights on this prefix. The bot guard must not see those requests. */
export function isVercelPlatformPath(pathname: string): boolean {
  return pathname === "/_vercel" || pathname.startsWith("/_vercel/");
}

const SESSION_COOKIES = ["__Secure-authjs.session-token", "authjs.session-token"];

/**
 * Signed-in people start on their dashboard, not on the public home page. Only the cookie is checked here:
 * an expired one still lands on the dashboard, which works signed out and where the session call clears it.
 * `/?home` always shows the public page, so an admin can still open and edit it.
 */
function isSignedInHome(request: NextRequest): boolean {
  const { pathname, searchParams } = request.nextUrl;
  return pathname === "/" && !searchParams.has("home") && SESSION_COOKIES.some((name) => request.cookies.has(name));
}

/** Refuses scrapers and floods before the app runs (see botGuard). */
export function proxy(request: NextRequest) {
  // /_vercel/insights and /_vercel/speed-insights are same-origin and handled by Vercel.
  if (isVercelPlatformPath(request.nextUrl.pathname)) return NextResponse.next();
  const h = request.headers;
  const verdict = checkRequest({
    path: request.nextUrl.pathname,
    host: h.get("host") ?? request.nextUrl.host,
    userAgent: h.get("user-agent") ?? "",
    secFetchSite: h.get("sec-fetch-site"),
    referer: h.get("referer"),
    origin: h.get("origin"),
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip"),
    prefetch: h.get("next-router-prefetch") === "1" || h.get("purpose") === "prefetch",
  });
  if (!verdict.ok) {
    return new NextResponse(verdict.status === 429 ? "Too many requests" : "Forbidden", {
      status: verdict.status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        ...(verdict.retryAfter ? { "Retry-After": String(verdict.retryAfter) } : {}),
      },
    });
  }
  const apex = wwwApexRedirect(h.get("host") ?? request.nextUrl.host, request.nextUrl);
  if (apex) return NextResponse.redirect(apex, 308);
  if (isSignedInHome(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url, { status: 307, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = {
  // Everything except build assets and static files (those are served from the CDN anyway).
  matcher: ["/((?!_next/static|_next/image|_vercel/|favicon\\.ico|robots\\.txt|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml|css|js|map|woff2?)$).*)"],
};
