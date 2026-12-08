"use client";

import { useI18n } from "@/lib/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

export const VROZEX_STUDIO_URL = "https://web.vrozex.com";

export function SiteFooter({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <footer className={cn("flex items-center justify-center", className)}>
      <a
        href={VROZEX_STUDIO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[11px] leading-none text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      >
        {t("nav.studioLink")}
      </a>
    </footer>
  );
}
