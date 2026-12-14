"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CONSENT_OPEN_EVENT } from "@/lib/consent";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { VROZEX_CONTACT_EMAIL, vrozexStudioUrl } from "@/lib/studio";
import { cn } from "@/lib/utils";

const footerLink =
  "whitespace-nowrap text-[11px] leading-none text-muted-foreground underline-offset-2 hover:text-foreground hover:underline";

export function SiteFooter({ className }: { className?: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <footer className={cn("flex flex-col items-center justify-center gap-1 px-3 py-1.5 text-center", className)}>
      <p className="max-w-3xl text-[10px] leading-snug text-muted-foreground">{t("legalUi.footerDisclaimer")}</p>
      <nav aria-label={t("legalUi.footerNav")} className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <Link href="/about" className={footerLink} aria-current={pathname === "/about" ? "page" : undefined}>
          {t("nav.about")}
        </Link>
        <Link href="/terms" className={footerLink} aria-current={pathname === "/terms" ? "page" : undefined}>
          {t("legalUi.terms")}
        </Link>
        <Link href="/privacy" className={footerLink} aria-current={pathname === "/privacy" ? "page" : undefined}>
          {t("legalUi.privacy")}
        </Link>
        <Link href="/cookies" className={footerLink} aria-current={pathname === "/cookies" ? "page" : undefined}>
          {t("legalUi.cookies")}
        </Link>
        <Link href="/disclaimer" className={footerLink} aria-current={pathname === "/disclaimer" ? "page" : undefined}>
          {t("legalUi.disclaimer")}
        </Link>
        <button
          type="button"
          className={footerLink}
          onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
        >
          {t("legalUi.consent")}
        </button>
        <a href={vrozexStudioUrl("invest_footer")} target="_blank" rel="noopener noreferrer" className={footerLink}>
          {t("nav.studioLink")}
        </a>
        <a href={`mailto:${VROZEX_CONTACT_EMAIL}`} className={footerLink}>
          {VROZEX_CONTACT_EMAIL}
        </a>
      </nav>
    </footer>
  );
}
