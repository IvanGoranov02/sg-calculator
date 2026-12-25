"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

import { SiteFooter } from "@/components/brand/SiteFooter";
import { VrozexWordmark } from "@/components/brand/VrozexWordmark";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { ProfileSettingsMenu } from "@/components/layout/ProfileSettingsMenu";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { clearPortfolioRelatedClientCachesOnSignOut } from "@/lib/invalidatePortfolioRelatedClientCaches";
import { cn } from "@/lib/utils";

const SECTIONS: { href: string; label?: string }[] = [
  { href: "/admin/cache" },
  { href: "/admin/verified", label: "Verified" },
  { href: "/admin/history", label: "History" },
  { href: "/admin/superinvestors", label: "Superinvestors" },
  { href: "/admin/analytics", label: "Statistics" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="z-10 border-b lg:sticky lg:top-0 border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-4 sm:px-6">
          <Link href="/dashboard" aria-label={t("nav.brandTitle")} className="inline-flex h-14 items-center">
            <VrozexWordmark decorative className="h-3.5 w-auto text-foreground" />
          </Link>
          {/* Phones and tablets: language, sign out, "Edit page" and the public home page are in the
              same profile menu as on the rest of the site, so the header stays short. */}
          <div className="ml-auto lg:hidden">
            <ProfileSettingsMenu />
          </div>
          <div className="hidden shrink-0 items-center gap-2 lg:order-last lg:ml-auto lg:flex">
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
          {/* Phones and tablets: the sections get their own row, so nothing sits under the buttons above. */}
          <nav aria-label={t("admin.title")} className="-mx-2 flex w-full flex-wrap pb-1 lg:mx-0 lg:w-auto lg:pb-0">
            {SECTIONS.map(({ href, label }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-10 items-center rounded-lg px-2 max-lg:min-h-[44px] text-sm transition-colors hover:text-foreground",
                    active ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  {label ?? t("admin.title")}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      <SiteFooter className="shrink-0 border-t border-border py-2" />
    </div>
  );
}
