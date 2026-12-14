"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";

import { SiteFooter } from "@/components/brand/SiteFooter";
import { VrozexWordmark } from "@/components/brand/VrozexWordmark";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { clearPortfolioRelatedClientCachesOnSignOut } from "@/lib/invalidatePortfolioRelatedClientCaches";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/dashboard" aria-label={t("nav.brandTitle")} className="hidden sm:inline-flex">
              <VrozexWordmark decorative className="h-3.5 w-auto text-foreground" />
            </Link>
            <Link href="/admin/cache" className="font-semibold tracking-tight text-foreground">
              {t("admin.title")}
            </Link>
            <Link href="/admin/verified" className="text-sm text-muted-foreground hover:text-foreground">
              Verified
            </Link>
            <Link href="/admin/history" className="text-sm text-muted-foreground hover:text-foreground">
              History
            </Link>
            <Link href="/admin/superinvestors" className="text-sm text-muted-foreground hover:text-foreground">
              Superinvestors
            </Link>
            <Link href="/admin/analytics" className="text-sm text-muted-foreground hover:text-foreground">
              Statistics
            </Link>
            <span className="hidden text-xs text-muted-foreground sm:inline">·</span>
            <Link
              href="/dashboard"
              className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline"
            >
              {t("admin.backToApp")}
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-border bg-card"
              onClick={() => {
                clearPortfolioRelatedClientCachesOnSignOut();
                void signOut({ callbackUrl: "/dashboard" });
              }}
            >
              {t("header.signOut")}
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      <SiteFooter className="min-h-9 shrink-0 border-t border-border py-2" />
    </div>
  );
}
