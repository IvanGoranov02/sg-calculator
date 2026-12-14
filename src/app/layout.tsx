import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";

import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import { VercelInsights } from "@/components/analytics/VercelInsights";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { CookieConsent } from "@/components/legal/CookieConsent";
import { TermsAcceptanceGate } from "@/components/legal/TermsAcceptanceGate";
import { SiteContentRuntime } from "@/components/editor/SiteContentRuntime";
import { LocaleProvider } from "@/lib/i18n/LocaleProvider";
import { PreferencesProvider } from "@/lib/preferences/PreferencesProvider";
import { THEME_STORAGE_KEY } from "@/lib/preferences/preferences";
import { PUBLIC_HOME_COPY } from "@/lib/publicHomeCopy";
import { canonicalSiteOrigin, googleSiteVerification } from "@/lib/site";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteOrigin = canonicalSiteOrigin();
const googleVerification = googleSiteVerification();
const home = PUBLIC_HOME_COPY.en;

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: "vrozex", template: "%s · vrozex" },
  description: home.description,
  applicationName: "vrozex",
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  openGraph: {
    type: "website",
    siteName: "vrozex",
    title: home.title,
    description: home.description,
    images: [{ url: "/brand/og.png", width: 1200, height: 630, alt: "vrozex" }],
  },
  twitter: {
    card: "summary_large_image",
    title: home.title,
    description: home.description,
    images: ["/brand/og.png"],
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");document.documentElement.classList.toggle("dark",t!=="light")}catch(e){document.documentElement.classList.add("dark")}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" href="/brand/icon-192.png" sizes="192x192" type="image/png" />
        <link rel="icon" href="/brand/icon-512.png" sizes="512x512" type="image/png" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <LocaleProvider>
          <PreferencesProvider>
            <AuthSessionProvider>
              {children}
              <SiteContentRuntime />
              <AnalyticsTracker />
              <VercelInsights />
              <CookieConsent />
              <TermsAcceptanceGate />
            </AuthSessionProvider>
          </PreferencesProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
