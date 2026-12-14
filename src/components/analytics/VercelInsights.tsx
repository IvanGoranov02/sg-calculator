"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useEffect } from "react";

import { useStatisticsConsent } from "@/components/legal/useStatisticsConsent";
import { beforeSendAnalytics, beforeSendSpeedInsights } from "@/lib/analytics/vercelTracking";
import { VERCEL_ATTRIBUTION_KEY } from "@/lib/consent";

/**
 * Speed Insights stores nothing on the device, so it loads immediately.
 * Web Analytics sets no cookie, but its script reads localStorage, so it waits for statistics consent.
 */
export function VercelInsights() {
  const statistics = useStatisticsConsent();
  return (
    <>
      {statistics ? <Analytics beforeSend={beforeSendAnalytics} /> : <BlockVercelAnalytics />}
      <SpeedInsights beforeSend={beforeSendSpeedInsights} />
    </>
  );
}

function BlockVercelAnalytics() {
  useEffect(() => {
    try {
      window.localStorage.removeItem(VERCEL_ATTRIBUTION_KEY);
    } catch {
      /* ignore */
    }
    const va = (window as Window & { va?: (name: string, fn: () => null) => void }).va;
    if (typeof va === "function") va("beforeSend", () => null);
  }, []);
  return null;
}
