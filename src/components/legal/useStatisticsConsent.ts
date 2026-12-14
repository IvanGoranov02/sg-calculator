"use client";

import { useSyncExternalStore } from "react";

import { CONSENT_CHANGED_EVENT, CONSENT_STORAGE_KEY, consentAllowsStatistics } from "@/lib/consent";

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

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** False on the server and until a stored acceptance exists. */
export function useStatisticsConsent(): boolean {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return consentAllowsStatistics(raw);
}
