"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ACCOUNT_DELETION_LOCAL_KEYS } from "@/config/legal";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { clearPortfolioRelatedClientCachesOnSignOut } from "@/lib/invalidatePortfolioRelatedClientCaches";

function clearLocalAccountData() {
  clearPortfolioRelatedClientCachesOnSignOut();
  try {
    for (const key of ACCOUNT_DELETION_LOCAL_KEYS) window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function AccountPrivacyPanel() {
  const { t } = useI18n();
  const { data, status } = useSession();
  const [confirmEmail, setConfirmEmail] = useState("");
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === "loading") {
    return <p className="text-sm text-muted-foreground">{t("legalUi.accountLoading")}</p>;
  }

  if (!data?.user) {
    return (
      <Card className="mx-auto max-w-lg border-border">
        <CardHeader>
          <CardTitle>{t("legalUi.accountTitle")}</CardTitle>
          <CardDescription>{t("legalUi.accountSignedOut")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button nativeButton={false} render={<Link href="/login" />}>
            {t("header.signIn")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const email = data.user.email ?? "";

  async function download() {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch("/api/account/export");
      if (!res.ok) {
        setError(t("legalUi.accountExportError"));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vrozex-account.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(t("legalUi.accountExportError"));
    } finally {
      setExporting(false);
    }
  }

  async function removeAccount() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmEmail }),
      });
      if (!res.ok) {
        setError(t("legalUi.accountDeleteError"));
        return;
      }
      clearLocalAccountData();
      await signOut({ callbackUrl: "/" });
    } catch {
      setError(t("legalUi.accountDeleteError"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("legalUi.accountTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{email}</p>
      </div>

      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-base">{t("legalUi.accountExportTitle")}</CardTitle>
          <CardDescription>{t("legalUi.accountExportBody")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" variant="outline" disabled={exporting} onClick={() => void download()}>
            {t("legalUi.accountExport")}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-base">{t("legalUi.accountDeleteTitle")}</CardTitle>
          <CardDescription>{t("legalUi.accountDeleteBody")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="confirm-email">{t("legalUi.accountConfirmLabel")}</Label>
            <Input
              id="confirm-email"
              type="email"
              autoComplete="off"
              value={confirmEmail}
              onChange={(event) => setConfirmEmail(event.target.value)}
              placeholder={email}
            />
          </div>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting || confirmEmail.trim().toLowerCase() !== email.trim().toLowerCase() || email === ""}
            onClick={() => void removeAccount()}
          >
            {t("legalUi.accountDelete")}
          </Button>
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <p className="text-xs leading-relaxed text-muted-foreground">
        <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
          {t("legalUi.privacy")}
        </Link>
      </p>
    </div>
  );
}
