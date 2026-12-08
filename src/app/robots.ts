import type { MetadataRoute } from "next";

/** Search engines may index the pages; the data API and admin are off limits, AI-training crawlers everywhere. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/admin"] },
      {
        userAgent: ["GPTBot", "CCBot", "ClaudeBot", "anthropic-ai", "Bytespider", "PerplexityBot", "Google-Extended", "Applebot-Extended", "meta-externalagent", "Amazonbot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "PetalBot"],
        disallow: "/",
      },
    ],
  };
}
