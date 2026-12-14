/**
 * Consent for storage that is not strictly necessary.
 * The choice itself is stored locally so the banner can stay dismissed.
 * No cookie is required for that choice.
 */

export const CONSENT_STORAGE_KEY = "sg.consent.v1";
export const CONSENT_CHANGED_EVENT = "sg-consent-changed";
export const CONSENT_OPEN_EVENT = "sg-consent-open";
export const CONSENT_VERSION = 1;

/** First-party statistics ids. Written only after statistics consent. */
export const ANALYTICS_VISITOR_KEY = "sg.analytics.visitor";
export const ANALYTICS_SESSION_KEY = "sg.analytics.session";
/** Admin browsers set this so later signed-out visits are not counted. */
export const ANALYTICS_OPTOUT_KEY = "sg.analytics.optout";

/**
 * Read by the Vercel Web Analytics script (`/_vercel/insights/script.js`).
 * The script writes it only after an identify/group call. This app never makes that call.
 */
export const VERCEL_ATTRIBUTION_KEY = "__va_attribution";

/** Carries the terms version across the Google redirect. Strictly necessary, short-lived. */
export const TERMS_ACCEPT_COOKIE = "sg-terms-accepted";
export const TERMS_ACCEPT_MAX_AGE_SEC = 60 * 60;

export type StoredConsent = {
  version: number;
  statistics: boolean;
  updatedAt: string;
};

export function parseConsent(raw: string | null | undefined): StoredConsent | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredConsent>;
    if (value.version !== CONSENT_VERSION) return null;
    if (typeof value.statistics !== "boolean") return null;
    if (typeof value.updatedAt !== "string" || value.updatedAt.trim() === "") return null;
    return { version: CONSENT_VERSION, statistics: value.statistics, updatedAt: value.updatedAt };
  } catch {
    return null;
  }
}

export function consentAllowsStatistics(raw: string | null | undefined): boolean {
  return parseConsent(raw)?.statistics === true;
}

export function serializeConsent(statistics: boolean, now = new Date()): string {
  const stored: StoredConsent = {
    version: CONSENT_VERSION,
    statistics,
    updatedAt: now.toISOString(),
  };
  return JSON.stringify(stored);
}

/** Device keys that identify a browser for statistics. Removed on reject. */
export const STATISTICS_DEVICE_KEYS = [
  ANALYTICS_VISITOR_KEY,
  ANALYTICS_SESSION_KEY,
  VERCEL_ATTRIBUTION_KEY,
] as const;
