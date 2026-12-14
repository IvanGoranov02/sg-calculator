import type { Metadata } from "next";

import { PUBLIC_HOME_COPY } from "@/lib/publicHomeCopy";
import { CANONICAL_SITE_ORIGIN } from "@/lib/site";
import {
  ABOUT_PAGE_DESCRIPTION,
  VROZEX_CONTACT_EMAIL,
  VROZEX_STUDIO_DESCRIPTION,
  VROZEX_STUDIO_ORIGIN,
} from "@/lib/studio";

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

/** Organization for vrozex, including the studio site under the same brand. */
export function organizationJsonLd() {
  const orgId = `${CANONICAL_SITE_ORIGIN}/#organization`;
  return {
    "@type": "Organization" as const,
    "@id": orgId,
    name: "vrozex",
    url: CANONICAL_SITE_ORIGIN,
    logo: { "@type": "ImageObject" as const, url: logoUrl },
    email: VROZEX_CONTACT_EMAIL,
    sameAs: [VROZEX_STUDIO_ORIGIN],
    subOrganization: {
      "@type": "Organization" as const,
      "@id": `${VROZEX_STUDIO_ORIGIN}/#organization`,
      name: "vrozex studio",
      url: VROZEX_STUDIO_ORIGIN,
      email: VROZEX_CONTACT_EMAIL,
      description: VROZEX_STUDIO_DESCRIPTION,
      parentOrganization: { "@id": orgId },
    },
  };
}

/** WebSite, SoftwareApplication, and Organization. No personal name. */
export function publicHomeJsonLd() {
  const org = organizationJsonLd();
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
        publisher: { "@id": org["@id"] },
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
        publisher: { "@id": org["@id"] },
      },
      org,
    ],
  };
}

/** About page plus the same Organization node, so both sites stay connected. */
export function aboutPageJsonLd() {
  const org = organizationJsonLd();
  return {
    "@context": "https://schema.org",
    "@graph": [
      org,
      {
        "@type": "AboutPage" as const,
        "@id": `${CANONICAL_SITE_ORIGIN}/about#webpage`,
        url: `${CANONICAL_SITE_ORIGIN}/about`,
        name: "About",
        description: ABOUT_PAGE_DESCRIPTION,
        about: { "@id": org["@id"] },
        mainEntity: { "@id": org["@id"] },
        inLanguage: ["en", "bg"],
      },
    ],
  };
}
