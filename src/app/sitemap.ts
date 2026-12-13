import type { MetadataRoute } from "next";

import { publicSitemapPaths } from "@/lib/indexing";
import { canonicalSiteOrigin } from "@/lib/site";

/** Public pages on the canonical origin. Private and redirect-only routes are omitted. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = canonicalSiteOrigin();
  return publicSitemapPaths().map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: "weekly",
    priority: path === "/stock" ? 1 : 0.7,
  }));
}
