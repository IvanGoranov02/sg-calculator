"use client";

import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";

import {
  appearanceContentKey,
  appearanceFromUnknown,
  readStoredAppearance,
  stampAppearance,
  type Appearance,
} from "@/lib/appearance/appearance";
import { usePreferences } from "@/lib/preferences/PreferencesProvider";

function isNewer(server: Appearance, local: Appearance): boolean {
  if (!server.updatedAt) return false;
  if (!local.updatedAt) return true;
  return server.updatedAt > local.updatedAt;
}

async function pushAppearance(appearance: Appearance): Promise<void> {
  const response = await fetch("/api/user/appearance", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ appearance }),
  });
  if (!response.ok) throw new Error("appearance sync failed");
}

/**
 * When the visitor is signed in, pull a newer account appearance and push local edits.
 * Failures stay local so a missing column (before the migration) does not block the UI.
 */
export function AppearanceSync() {
  const { status } = useSession();
  const { appearance, replaceAppearance } = usePreferences();
  const synced = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") {
      setReady(false);
      synced.current = null;
      return;
    }
    let cancel = false;
    (async () => {
      try {
        const response = await fetch("/api/user/appearance");
        if (!response.ok) return;
        const body = (await response.json()) as { appearance?: unknown };
        if (cancel) return;
        const server = appearanceFromUnknown(body.appearance);
        const local = readStoredAppearance();
        if (server && isNewer(server, local) && appearanceContentKey(server) !== appearanceContentKey(local)) {
          synced.current = appearanceContentKey(server);
          replaceAppearance(server);
          return;
        }
        if (!server || (local.updatedAt && (!server.updatedAt || local.updatedAt > server.updatedAt))) {
          const stamped = local.updatedAt ? local : stampAppearance(local);
          synced.current = appearanceContentKey(stamped);
          if (!local.updatedAt) replaceAppearance(stamped);
          await pushAppearance(stamped);
        } else {
          synced.current = appearanceContentKey(local);
        }
      } catch {
        /* localStorage remains the source of truth */
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [replaceAppearance, status]);

  useEffect(() => {
    if (status !== "authenticated" || !ready) return;
    const key = appearanceContentKey(appearance);
    if (synced.current === key) return;
    const timer = window.setTimeout(() => {
      synced.current = key;
      const stamped = appearance.updatedAt ? appearance : stampAppearance(appearance);
      void pushAppearance(stamped).catch(() => {
        synced.current = null;
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [appearance, ready, status]);

  return null;
}
