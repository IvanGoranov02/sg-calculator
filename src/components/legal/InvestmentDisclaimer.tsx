"use client";

import Link from "next/link";

import { useI18n } from "@/lib/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

/** Short warning next to calculators, valuations, and generated notes. */
export function InvestmentDisclaimer({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      {t("legalUi.shortDisclaimer")}{" "}
      <Link href="/disclaimer" className="underline underline-offset-2 hover:text-foreground">
        {t("legalUi.disclaimer")}
      </Link>
    </p>
  );
}
