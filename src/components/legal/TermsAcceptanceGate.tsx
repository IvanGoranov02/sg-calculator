"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TERMS_VERSION } from "@/config/legal";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { clearPortfolioRelatedClientCachesOnSignOut } from "@/lib/invalidatePortfolioRelatedClientCaches";

const OPEN_PATHS = ["/terms", "/privacy", "/cookies", "/disclaimer", "/account", "/login"];

export function TermsAcceptanceGate() {
  const { t } = useI18n();
  const pathname = usePathname();
  const { data, status, update } = useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  if (status !== "authenticated" || !data?.user) return null;
  if (data.user.termsVersion === TERMS_VERSION) return null;
  if (OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return null;

  async function accept() {
    setPending(true);
    setError(false);
    try {
      const res = await fetch("/api/account/terms", { method: "POST" });
      if (!res.ok) {
        setError(true);
        return;
      }
      await update();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="bg-scrim fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="terms-gate-title"
        className="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl"
      >
        <h2 id="terms-gate-title" className="text-base font-semibold">
          {t("legalUi.gateTitle")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("legalUi.gateBody")}</p>
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <Link href="/terms" className="underline underline-offset-2">
            {t("legalUi.terms")}
          </Link>
          <Link href="/privacy" className="underline underline-offset-2">
            {t("legalUi.privacy")}
          </Link>
          <Link href="/account" className="underline underline-offset-2">
            {t("legalUi.deleteInstead")}
          </Link>
        </p>
        {error ? <p className="mt-3 text-sm text-destructive">{t("legalUi.gateError")}</p> : null}
        <div className="mt-4 grid grid-cols-2 gap-2 max-sm:grid-cols-1">
          <Button
            type="button"
            variant="outline"
            className="w-full max-lg:min-h-[44px]"
            onClick={() => {
              clearPortfolioRelatedClientCachesOnSignOut();
              void signOut({ callbackUrl: "/dashboard" });
            }}
          >
            {t("header.signOut")}
          </Button>
          <Button type="button" variant="outline" className="w-full max-lg:min-h-[44px]" disabled={pending} onClick={() => void accept()}>
            {t("legalUi.gateAccept")}
          </Button>
        </div>
      </div>
    </div>
  );
}
