import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";

import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { SiteContentRuntime } from "@/components/editor/SiteContentRuntime";
import { LocaleProvider } from "@/lib/i18n/LocaleProvider";
import { PreferencesProvider } from "@/lib/preferences/PreferencesProvider";
import { THEME_STORAGE_KEY } from "@/lib/preferences/preferences";
import { canonicalSiteOrigin } from "@/lib/site";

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

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: "StockGauge by Vrozex", template: "%s · StockGauge" },
  description: "Stock analysis, DCF, and watchlist. StockGauge by Vrozex.",
  applicationName: "StockGauge",
  openGraph: {
    type: "website",
    siteName: "StockGauge",
    title: "StockGauge by Vrozex",
    description: "Stock analysis, DCF, and watchlist. StockGauge by Vrozex.",
  },
  twitter: {
    card: "summary_large_image",
    title: "StockGauge by Vrozex",
    description: "Stock analysis, DCF, and watchlist. StockGauge by Vrozex.",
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
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <LocaleProvider>
          <PreferencesProvider>
            <AuthSessionProvider>
              {children}
              <SiteContentRuntime />
              <AnalyticsTracker />
            </AuthSessionProvider>
          </PreferencesProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
