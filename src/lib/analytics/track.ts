"use client";

import type { IncomingEvent } from "@/lib/analytics/classify";
import {
  ANALYTICS_OPTOUT_KEY,
  ANALYTICS_SESSION_KEY,
  ANALYTICS_VISITOR_KEY,
  CONSENT_STORAGE_KEY,
  consentAllowsStatistics,
} from "@/lib/consent";

/**
 * Browser side of site statistics. Events are queued and sent in small batches; nothing here can
 * throw into the page. Admin browsers set an opt-out flag so their later anonymous visits are
 * not counted either.
 */

const VISITOR_KEY = ANALYTICS_VISITOR_KEY;
const SESSION_KEY = ANALYTICS_SESSION_KEY;
const OPT_OUT_KEY = ANALYTICS_OPTOUT_KEY;
/** A new visit starts after 30 minutes without activity. */
const SESSION_IDLE_MS = 30 * 60_000;

let queue: IncomingEvent[] = [];
let timer: number | null = null;

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: ids just last for this page */
  }
}

let memoryVisitor: string | null = null;
let memorySession: { id: string; at: number } | null = null;

/** Drop ids kept only in this page, so a later opt-in cannot reuse a rejected visitor. */
export function forgetStatisticsIds() {
  memoryVisitor = null;
  memorySession = null;
  queue = [];
  if (timer != null && typeof window !== "undefined") window.clearTimeout(timer);
  timer = null;
}

function visitorId(): string {
  const v = read(VISITOR_KEY) ?? memoryVisitor ?? randomId();
  memoryVisitor = v;
  write(VISITOR_KEY, v);
  return v;
}

function sessionId(): string {
  const now = Date.now();
  let s = memorySession;
  try {
    const raw = read(SESSION_KEY);
    if (raw) s = JSON.parse(raw) as { id: string; at: number };
  } catch {
    /* ignore */
  }
  if (!s || typeof s.id !== "string" || now - Number(s.at) > SESSION_IDLE_MS) s = { id: randomId(), at: now };
  s = { id: s.id, at: now };
  memorySession = s;
  write(SESSION_KEY, JSON.stringify(s));
  return s.id;
}

export function setAnalyticsOptOut(on: boolean) {
  if (on) write(OPT_OUT_KEY, "1");
}

function optedOut(): boolean {
  return read(OPT_OUT_KEY) === "1";
}

/** Statistics ids are written only after an explicit opt-in. */
function statisticsAllowed(): boolean {
  return consentAllowsStatistics(read(CONSENT_STORAGE_KEY)) && !optedOut();
}

function flush(useBeacon = false) {
  if (timer != null) {
    window.clearTimeout(timer);
    timer = null;
  }
  if (queue.length === 0 || !statisticsAllowed()) {
    queue = [];
    return;
  }
  const body = JSON.stringify({ visitor: visitorId(), session: sessionId(), events: queue.splice(0, 25) });
  try {
    if (useBeacon && navigator.sendBeacon) {
      navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => undefined);
    }
  } catch {
    /* never break the page */
  }
  if (queue.length > 0) flush(useBeacon);
}

function enqueue(ev: IncomingEvent, now = false) {
  if (typeof window === "undefined" || !statisticsAllowed()) return;
  queue.push(ev);
  if (now || queue.length >= 20) flush();
  else if (timer == null) timer = window.setTimeout(() => flush(), 4000);
}

export function trackView(path: string, referrer?: string) {
  enqueue({ kind: "view", path, referrer }, true);
}

export function trackLeave(path: string, durationMs: number) {
  if (durationMs < 500) return;
  enqueue({ kind: "leave", path, durationMs: Math.round(durationMs) });
  flush(true);
}

/** Records that a feature was used, e.g. track("watchlist.add", { symbol: "AAPL" }). */
export function track(name: string, detail?: Record<string, string | number | boolean | null>) {
  if (typeof window === "undefined") return;
  enqueue({ kind: "feature", path: window.location.pathname, name, detail });
}

export function flushOnHide() {
  flush(true);
}
