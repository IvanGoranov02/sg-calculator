"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import {
  CONSENT_CHANGED_EVENT,
  CONSENT_OPEN_EVENT,
  CONSENT_STORAGE_KEY,
  STATISTICS_DEVICE_KEYS,
  parseConsent,
  serializeConsent,
} from "@/lib/consent";
import { useI18n } from "@/lib/i18n/LocaleProvider";

const SERVER_SNAPSHOT = "server";

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === CONSENT_STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
  };
}

function storedRaw(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeConsent(statistics: boolean) {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, serializeConsent(statistics));
    if (!statistics) {
      for (const key of STATISTICS_DEVICE_KEYS) window.localStorage.removeItem(key);
    }
  } catch {
    /* storage blocked: the choice simply does not stick */
  }
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
}

export function CookieConsent() {
  const { t } = useI18n();
  const raw = useSyncExternalStore(subscribe, storedRaw, () => SERVER_SNAPSHOT);
  const [forced, setForced] = useState(false);
  const [details, setDetails] = useState(false);
  const [statistics, setStatistics] = useState(false);

  useEffect(() => {
    const open = () => {
      setForced(true);
      setDetails(true);
      setStatistics(parseConsent(storedRaw())?.statistics === true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, open);
  }, []);

  if (raw === SERVER_SNAPSHOT) return null;
  const decided = parseConsent(raw);
  if (!forced && decided) return null;

  function acceptAll() {
    writeConsent(true);
    setForced(false);
    setDetails(false);
  }

  function rejectAll() {
    writeConsent(false);
    setForced(false);
    setDetails(false);
    setStatistics(false);
  }

  function save() {
    writeConsent(statistics);
    setForced(false);
    setDetails(false);
  }

  return (
    <div className="fixed inset-x-3 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-xl lg:bottom-4">
      <section
        aria-labelledby="cookie-consent-title"
        className="rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-xl max-lg:max-h-[calc(100dvh-4.75rem-env(safe-area-inset-bottom,0px))] max-lg:overflow-y-auto"
      >
        <h2 id="cookie-consent-title" className="text-sm font-semibold">
          {t("legalUi.consentTitle")}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("legalUi.consentBody")}{" "}
          <Link href="/cookies" className="underline underline-offset-2 hover:text-foreground">
            {t("legalUi.cookies")}
          </Link>
        </p>

        {details ? (
          <fieldset className="mt-3 space-y-2">
            <legend className="sr-only">{t("legalUi.consentChoose")}</legend>
            <label className="flex items-start gap-2 text-xs leading-relaxed max-lg:min-h-[44px]">
              <input type="checkbox" checked disabled className="mt-0.5 shrink-0 accent-primary max-lg:size-5" />
              <span>
                <span className="font-medium text-foreground">{t("legalUi.consentNecessary")}</span>
                <span className="mt-0.5 block text-muted-foreground">{t("legalUi.consentNecessaryHint")}</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-xs leading-relaxed max-lg:min-h-[44px]">
              <input
                type="checkbox"
                checked={statistics}
                onChange={(event) => setStatistics(event.target.checked)}
                className="mt-0.5 shrink-0 accent-primary max-lg:size-5"
              />
              <span>
                <span className="font-medium text-foreground">{t("legalUi.consentStatistics")}</span>
                <span className="mt-0.5 block text-muted-foreground">{t("legalUi.consentStatisticsHint")}</span>
              </span>
            </label>
          </fieldset>
        ) : null}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="w-full max-lg:min-h-[44px]" onClick={rejectAll}>
            {t("legalUi.consentReject")}
          </Button>
          <Button type="button" variant="outline" className="w-full max-lg:min-h-[44px]" onClick={acceptAll}>
            {t("legalUi.consentAccept")}
          </Button>
        </div>
        {details ? (
          <Button type="button" variant="outline" className="mt-2 w-full max-lg:min-h-[44px]" onClick={save}>
            {t("legalUi.consentSave")}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="mt-2 w-full max-lg:min-h-[44px]"
            onClick={() => {
              setDetails(true);
              setStatistics(decided?.statistics === true);
            }}
          >
            {t("legalUi.consentChoose")}
          </Button>
        )}
      </section>
    </div>
  );
}
