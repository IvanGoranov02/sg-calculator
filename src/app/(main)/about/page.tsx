import type { Metadata } from "next";

import { AboutPageView } from "@/components/about/AboutPageView";
import { aboutPageJsonLd } from "@/lib/publicHome";
import { ABOUT_PAGE_DESCRIPTION } from "@/lib/studio";

export const metadata: Metadata = {
  title: "About",
  description: ABOUT_PAGE_DESCRIPTION,
  alternates: { canonical: "/about" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "About",
    description: ABOUT_PAGE_DESCRIPTION,
    url: "/about",
  },
};

/** Public about page. Indexed, and linked from the site footer. */
export default function AboutPage() {
  const jsonLd = JSON.stringify(aboutPageJsonLd()).replace(/</g, "\\u003c");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <AboutPageView />
    </>
  );
}
