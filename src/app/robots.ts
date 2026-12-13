import type { MetadataRoute } from "next";

import { PRIVATE_PATHS } from "@/lib/indexing";
import { canonicalSiteOrigin } from "@/lib/site";

/** Search engines may index public pages. Signed-in routes, the API, and admin are off limits. */
export default function robots(): MetadataRoute.Robots {
  return {
    sitemap: `${canonicalSiteOrigin()}/sitemap.xml`,
    rules: [
      { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] },
      {
        userAgent: ["GPTBot", "CCBot", "ClaudeBot", "anthropic-ai", "Bytespider", "PerplexityBot", "Google-Extended", "Applebot-Extended", "meta-externalagent", "Amazonbot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "PetalBot"],
        disallow: "/",
      },
    ],
  };
}
