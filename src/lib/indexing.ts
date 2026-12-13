import { SEED_READS } from "@/data/seedReads";
import { SUPER_INVESTORS } from "@/lib/superinvestors/investors";

/**
 * Public pages for Google. The stock landing is the public front door.
 * `/` only redirects, and the signed-in dashboard is not a public page.
 */
export const PUBLIC_HUBS = [
  "/stock",
  "/compare",
  "/dcf-calculator",
  "/dividend-calculator",
  "/events",
  "/superinvestors",
  "/reads",
] as const;

/** Signed-in and account routes. Crawlers should not index them. */
export const PRIVATE_PATHS = [
  "/api/",
  "/admin",
  "/dashboard",
  "/watchlist",
  "/portfolio",
  "/login",
  "/reads/new",
  "/reads/*/edit",
] as const;

/** Hub pages plus investor profiles and built-in reads. */
export function publicSitemapPaths(): string[] {
  return [
    ...PUBLIC_HUBS,
    ...SUPER_INVESTORS.map((investor) => `/superinvestors/${investor.slug}`),
    ...SEED_READS.map((read) => `/reads/${read.slug}`),
  ];
}
