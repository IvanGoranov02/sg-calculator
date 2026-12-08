"use client";

import { useI18n } from "@/lib/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

export const VROZEX_STUDIO_URL = "https://web.vrozex.com";
export const VROZEX_CONTACT_EMAIL = "contact@vrozex.com";

const footerLink =
  "text-[11px] leading-none text-muted-foreground underline-offset-2 hover:text-foreground hover:underline";

export function SiteFooter({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <footer className={cn("flex flex-row flex-nowrap items-center justify-center gap-3 px-3", className)}>
      <a href={VROZEX_STUDIO_URL} target="_blank" rel="noopener noreferrer" className={footerLink}>
        {t("nav.studioLink")}
      </a>
      <a href={`mailto:${VROZEX_CONTACT_EMAIL}`} className={footerLink}>
        {VROZEX_CONTACT_EMAIL}
      </a>
    </footer>
  );
}
