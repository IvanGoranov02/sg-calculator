import type { Metadata, MetadataRoute } from "next";

import { LEGAL_LAST_UPDATED, LEGAL_PATHS } from "@/config/legal";
import { SUPER_INVESTORS } from "@/lib/superinvestors/investors";
import { canonicalSiteOrigin } from "@/lib/site";

/**
 * Public pages for Google. `/` is the public homepage.
 * The signed-in dashboard is not a public page.
 * Article URLs are added from published reads, not from the built-in seed list.
 */
export const PUBLIC_HUBS = [
  "/",
  "/about",
  "/stock",
  "/compare",
  "/dcf-calculator",
  "/dividend-calculator",
  "/events",
  "/superinvestors",
  "/reads",
  ...LEGAL_PATHS,
] as const;

/** Signed-in and account pages. A crawler that already knows the URL should drop it. */
export const privateRobots: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false },
};

/** Signed-in and account routes. Crawlers should not index them. */
export const PRIVATE_PATHS = [
  "/api/",
  "/admin",
  "/dashboard",
  "/watchlist",
  "/portfolio",
  "/login",
  "/account",
  "/reads/new",
  "/reads/*/edit",
] as const;

/** A row from the public reads list. Drafts stay out of the sitemap. */
export type SitemapRead = {
  slug: string;
  status: "draft" | "published";
  updatedAt?: string | null;
  publishedAt?: string | null;
};

/** Hub pages plus investor profiles. Published reads are added separately. */
export function publicSitemapPaths(): string[] {
  return [...PUBLIC_HUBS, ...SUPER_INVESTORS.map((investor) => `/superinvestors/${investor.slug}`)];
}

function readLastModified(read: SitemapRead): Date | undefined {
  for (const value of [read.updatedAt, read.publishedAt]) {
    if (typeof value !== "string" || value.trim() === "") continue;
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return undefined;
}

/** Public article path. Empty slugs and slugs with path characters are skipped. */
function publishedReadPath(slug: string): string | null {
  const trimmed = slug.trim();
  if (!trimmed || /[/?#\\]/.test(trimmed)) return null;
  return `/reads/${encodeURIComponent(trimmed)}`;
}

/** Published articles only, in the order they were given. */
export function publishedReadSitemapEntries(reads: readonly SitemapRead[], origin: string): MetadataRoute.Sitemap {
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];
  for (const read of reads) {
    if (read.status !== "published") continue;
    const path = publishedReadPath(read.slug);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const lastModified = readLastModified(read);
    entries.push({
      url: `${origin}${path}`,
      changeFrequency: "weekly",
      priority: 0.7,
      ...(lastModified ? { lastModified } : {}),
    });
  }
  return entries;
}

/** Hubs, investor profiles, and published reads. Other routes stay as they were. */
export function publicSitemapEntries(
  reads: readonly SitemapRead[],
  origin = canonicalSiteOrigin(),
): MetadataRoute.Sitemap {
  const legalUpdated = new Date(`${LEGAL_LAST_UPDATED}T00:00:00.000Z`);
  const pages = publicSitemapPaths().map((path) => {
    const legal = (LEGAL_PATHS as readonly string[]).includes(path);
    return {
      url: path === "/" ? origin : `${origin}${path}`,
      changeFrequency: "weekly" as const,
      priority: path === "/" || path === "/stock" ? 1 : legal ? 0.4 : 0.7,
      ...(legal ? { lastModified: legalUpdated } : {}),
    };
  });
  return [...pages, ...publishedReadSitemapEntries(reads, origin)];
}

/**
 * Build the sitemap from the public reads list.
 * A failed load leaves the hubs and investor profiles in place.
 */
export async function sitemapFromPublishedReads(
  loadPublishedReads: () => Promise<readonly SitemapRead[]>,
): Promise<MetadataRoute.Sitemap> {
  let reads: readonly SitemapRead[] = [];
  try {
    reads = await loadPublishedReads();
  } catch (error) {
    console.error("sitemap listReads failed", error);
  }
  return publicSitemapEntries(reads);
}
