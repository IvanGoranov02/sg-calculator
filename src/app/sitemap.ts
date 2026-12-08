import type { MetadataRoute } from "next";

import { canonicalSiteOrigin } from "@/lib/site";

const PATHS = [
  "/dashboard",
  "/stock",
  "/compare",
  "/dcf-calculator",
  "/dividend-calculator",
  "/watchlist",
  "/portfolio",
  "/events",
  "/superinvestors",
  "/reads",
  "/login",
];

/** Public pages on the canonical origin. The old Vercel host is not listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = canonicalSiteOrigin();
  return PATHS.map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: "weekly",
    priority: path === "/dashboard" ? 1 : 0.7,
  }));
}
