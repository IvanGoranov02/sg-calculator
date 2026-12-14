"use client";

import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { flushOnHide, forgetStatisticsIds, setAnalyticsOptOut, trackLeave, trackView } from "@/lib/analytics/track";
import { CONSENT_CHANGED_EVENT, CONSENT_STORAGE_KEY, consentAllowsStatistics } from "@/lib/consent";

/**
 * Counts page views and time on page for site statistics. Admins are never counted: once an
 * admin signs in on a browser, that browser stays out of the numbers even when signed out.
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const { data, status } = useSession();
  const isAdmin = Boolean(data?.user?.isAdmin);
  const current = useRef<{ path: string; since: number; visibleMs: number; visibleSince: number | null } | null>(null);
  const firstView = useRef(true);

  useEffect(() => {
    if (isAdmin) setAnalyticsOptOut(true);
  }, [isAdmin]);

  useEffect(() => {
    const onConsent = () => {
      let allowed = false;
      try {
        allowed = consentAllowsStatistics(localStorage.getItem(CONSENT_STORAGE_KEY));
      } catch {
        allowed = false;
      }
      if (!allowed) {
        forgetStatisticsIds();
        return;
      }
      if (!pathname || pathname.startsWith("/admin") || isAdmin) return;
      trackView(pathname, document.referrer || undefined);
    };
    window.addEventListener(CONSENT_CHANGED_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onConsent);
  }, [pathname, isAdmin]);

  useEffect(() => {
    // Wait for the session so an admin's first page is not counted before we know who it is.
    if (status === "loading" || isAdmin || !pathname || pathname.startsWith("/admin")) return;
    const now = Date.now();
    const prev = current.current;
    if (prev && prev.path !== pathname) {
      const visible = prev.visibleMs + (prev.visibleSince != null ? now - prev.visibleSince : 0);
      trackLeave(prev.path, visible);
    }
    if (!prev || prev.path !== pathname) {
      const visible = document.visibilityState === "visible";
      current.current = { path: pathname, since: now, visibleMs: 0, visibleSince: visible ? now : null };
      trackView(pathname, firstView.current ? document.referrer || undefined : undefined);
      firstView.current = false;
    }
  }, [pathname, status, isAdmin]);

  useEffect(() => {
    // Time on page counts only while the tab is visible; leaving the tab sends what was collected.
    const onVisibility = () => {
      const cur = current.current;
      if (!cur) return;
      const now = Date.now();
      if (document.visibilityState === "hidden") {
        if (cur.visibleSince != null) {
          cur.visibleMs += now - cur.visibleSince;
          cur.visibleSince = null;
        }
        trackLeave(cur.path, cur.visibleMs);
        cur.visibleMs = 0;
        flushOnHide();
      } else if (cur.visibleSince == null) {
        cur.visibleSince = now;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return null;
}
