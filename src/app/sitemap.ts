import type { MetadataRoute } from "next";
import { connection } from "next/server";

import { sitemapFromPublishedReads } from "@/lib/indexing";
import { listReads } from "@/lib/reads";

export const dynamic = "force-dynamic";

/**
 * Public pages on the canonical origin. Private and redirect-only routes are omitted.
 * Article URLs come from `listReads(false)`, the same list the public /reads page uses.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return sitemapFromPublishedReads(() => listReads(false));
}
