"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { SiteFooter } from "@/components/brand/SiteFooter";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { SIDEBAR_OPEN_WIDTH, SIDEBAR_RAIL_WIDTH, Sidebar } from "@/components/layout/Sidebar";
import { TopHeader } from "@/components/layout/TopHeader";
import { StockQuickViewProvider } from "@/components/stock/StockQuickView";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { SIDEBAR_PINNED_KEY } from "@/lib/preferences/preferences";

const PIN_EVENT = "sg-sidebar-pinned";

function readPinned(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_PINNED_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribePinned(onChange: () => void) {
  window.addEventListener(PIN_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PIN_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

type ResponsiveAppShellProps = {
  children: React.ReactNode;
};

export function ResponsiveAppShell({ children }: ResponsiveAppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Collapsed rail by default; the server renders it unpinned and the browser applies a saved pin.
  const pinned = useSyncExternalStore(subscribePinned, readPinned, () => false);
  const [hovered, setHovered] = useState(false);
  const hoverTimer = useRef<number | null>(null);
  const { t } = useI18n();
  const pathname = usePathname();

  const togglePinned = useCallback(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PINNED_KEY, readPinned() ? "0" : "1");
    } catch {
      /* storage blocked: nothing to remember */
    }
    window.dispatchEvent(new Event(PIN_EVENT));
  }, []);

  // A short delay before opening, so moving the pointer past the rail does not flash it open.
  const onEnter = useCallback(() => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHovered(true), 90);
  }, []);
  const onLeave = useCallback(() => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHovered(false), 120);
  }, []);
  useEffect(
    () => () => {
      if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    },
    [],
  );

  function closeMobileNav() {
    setMobileNavOpen(false);
  }

  const open = pinned || hovered;

  return (
    <StockQuickViewProvider>
    <div className="flex h-dvh overflow-hidden bg-background">
      {/* Desktop: the rail keeps its width in the layout; hovering opens the sidebar over the page
          instead of pushing it, so charts are not re-laid-out on every animation frame. Pinned
          open, the page makes room once (no animation). */}
      <div
        className="hidden shrink-0 lg:block"
        style={{ width: pinned ? SIDEBAR_OPEN_WIDTH : SIDEBAR_RAIL_WIDTH }}
        aria-hidden
      />
      <div
        className="fixed inset-y-0 left-0 z-40 hidden lg:flex"
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        onFocus={() => setHovered(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovered(false);
        }}
      >
        <Sidebar
          collapsed={!open}
          pinned={pinned}
          onTogglePinned={togglePinned}
          className={open && !pinned ? "shadow-2xl shadow-black/40" : undefined}
        />
      </div>

      {mobileNavOpen ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/70 lg:hidden"
            aria-label={t("header.closeMenu")}
            onClick={closeMobileNav}
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-[min(18rem,88vw)] lg:hidden">
            <Sidebar
              className="w-full max-w-none border-r-0 shadow-2xl"
              fullWidth
              collapsed={false}
              onNavigate={closeMobileNav}
            />
          </aside>
        </>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopHeader />
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-clip px-4 pb-[calc(12rem+env(safe-area-inset-bottom,0px))] [@media(max-height:500px)]:pb-[calc(3.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-6 sm:pt-6 lg:py-6 lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {/* Keyed by route so content gently animates in on each navigation. */}
          <div key={pathname} className="animate-page-in">
            {children}
          </div>
        </main>
        <SiteFooter className="hidden shrink-0 border-t border-border bg-background py-2 lg:flex" />
      </div>

      {/* Phones: the sidebar footer is inside the drawer, so the studio link sits above the tab bar. */}
      <SiteFooter className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-30 border-t border-border bg-popover/95 py-1.5 backdrop-blur-md lg:hidden [@media(max-height:500px)]:hidden" />
      <MobileTabBar onMore={() => setMobileNavOpen(true)} />
    </div>
    </StockQuickViewProvider>
  );
}
