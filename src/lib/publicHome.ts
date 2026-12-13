import type { Metadata } from "next";

import { PUBLIC_HOME_COPY } from "@/lib/publicHomeCopy";
import { CANONICAL_SITE_ORIGIN } from "@/lib/site";

/** Same public contacts as the site footer. */
const CONTACT_EMAIL = "contact@vrozex.com";
const STUDIO_URL = "https://web.vrozex.com";

const home = PUBLIC_HOME_COPY.en;
const logoUrl = `${CANONICAL_SITE_ORIGIN}/brand/icon-512.png`;

const socialImage = {
  url: "/brand/og.png",
  width: 1200,
  height: 630,
  alt: "vrozex",
} as const;

/** Metadata for `/`. `title.absolute` skips the "%s · vrozex" template. */
export const publicHomeMetadata: Metadata = {
  title: { absolute: home.title },
  description: home.description,
  alternates: { canonical: CANONICAL_SITE_ORIGIN },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: "vrozex",
    title: home.title,
    description: home.description,
    url: CANONICAL_SITE_ORIGIN,
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: home.title,
    description: home.description,
    images: [socialImage.url],
  },
};

/** WebSite, SoftwareApplication, and Organization. No personal name. */
export function publicHomeJsonLd() {
  const orgId = `${CANONICAL_SITE_ORIGIN}/#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${CANONICAL_SITE_ORIGIN}/#website`,
        name: "vrozex",
        url: CANONICAL_SITE_ORIGIN,
        description: home.description,
        inLanguage: ["en", "bg"],
        publisher: { "@id": orgId },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${CANONICAL_SITE_ORIGIN}/#app`,
        name: "vrozex",
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web",
        url: CANONICAL_SITE_ORIGIN,
        description: home.description,
        image: logoUrl,
        publisher: { "@id": orgId },
      },
      {
        "@type": "Organization",
        "@id": orgId,
        name: "vrozex",
        url: CANONICAL_SITE_ORIGIN,
        logo: { "@type": "ImageObject", url: logoUrl },
        email: CONTACT_EMAIL,
        sameAs: [STUDIO_URL],
      },
    ],
  };
}
