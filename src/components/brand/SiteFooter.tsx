"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useI18n } from "@/lib/i18n/LocaleProvider";
import { VROZEX_CONTACT_EMAIL, vrozexStudioUrl } from "@/lib/studio";
import { cn } from "@/lib/utils";

const footerLink =
  "whitespace-nowrap text-[11px] leading-none text-muted-foreground underline-offset-2 hover:text-foreground hover:underline";

export function SiteFooter({ className }: { className?: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <footer className={cn("flex flex-row flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3", className)}>
      <Link
        href="/about"
        className={footerLink}
        aria-current={pathname === "/about" ? "page" : undefined}
      >
        {t("nav.about")}
      </Link>
      <a
        href={vrozexStudioUrl("invest_footer")}
        target="_blank"
        rel="noopener noreferrer"
        className={footerLink}
      >
        {t("nav.studioLink")}
      </a>
      <a href={`mailto:${VROZEX_CONTACT_EMAIL}`} className={footerLink}>
        {VROZEX_CONTACT_EMAIL}
      </a>
    </footer>
  );
}
