"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { beforeSendAnalytics, beforeSendSpeedInsights } from "@/lib/analytics/vercelTracking";

/** Web Analytics and Speed Insights for the Next.js app on Vercel. */
export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={beforeSendAnalytics} />
      <SpeedInsights beforeSend={beforeSendSpeedInsights} />
    </>
  );
}
