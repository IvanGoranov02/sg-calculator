"use client";

import {
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CalendarClock,
  Calculator,
  Coins,
  Coffee,
  GitCompareArrows,
  LayoutDashboard,
  LineChart,
  ListPlus,
  Pin,
  PinOff,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

import { VrozexMark, VrozexWordmark } from "@/components/brand/VrozexWordmark";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { cn } from "@/lib/utils";
import { vrozexStudioUrl } from "@/lib/studio";

type SidebarProps = {
  className?: string;
  /** Narrow rail with icons only; labels stay mounted and fade, so expanding never re-lays out the items. */
  collapsed?: boolean;
  /** Desktop: whether the sidebar is pinned open (shown when `onTogglePinned` is given). */
  pinned?: boolean;
  onTogglePinned?: () => void;
  /** Call when a nav link is clicked (e.g. close mobile drawer). */
  onNavigate?: () => void;
  /** Mobile drawer: take the drawer's width instead of the rail / open widths. */
  fullWidth?: boolean;
};

const nav = [
  { href: "/dashboard", labelKey: "nav.dashboard" as const, icon: LayoutDashboard },
  { href: "/reads", labelKey: "nav.reads" as const, icon: BookOpen },
  { href: "/stock", labelKey: "nav.stockAnalysis" as const, icon: LineChart },
  { href: "/compare", labelKey: "nav.compare" as const, icon: GitCompareArrows },
  { href: "/dcf-calculator", labelKey: "nav.dcfCalculator" as const, icon: Calculator },
  { href: "/dividend-calculator", labelKey: "nav.dividendCalculator" as const, icon: Coins },
  { href: "/watchlist", labelKey: "nav.watchlist" as const, icon: ListPlus },
  { href: "/portfolio", labelKey: "nav.portfolio" as const, icon: Briefcase },
  { href: "/events", labelKey: "nav.events" as const, icon: CalendarClock },
  { href: "/superinvestors", labelKey: "nav.superinvestors" as const, icon: Users },

];

/** Rail and open widths; icons sit at the same x in both, so only the labels appear. */
export const SIDEBAR_RAIL_WIDTH = "4.25rem";
export const SIDEBAR_OPEN_WIDTH = "13rem";

export function Sidebar({ className, collapsed = false, pinned = false, onTogglePinned, onNavigate, fullWidth = false }: SidebarProps) {
  const pathname = usePathname();
  const { t, locale } = useI18n();
  const { data: session } = useSession();
  const isAdmin = !!session?.user?.isAdmin;
  const bg = locale === "bg";
  const pinLabel = pinned ? (bg ? "Откачи менюто" : "Unpin sidebar") : bg ? "Закачи менюто отворено" : "Keep sidebar open";
  const label = (text: string) => (
    <span
      className={cn(
        "min-w-0 flex-1 truncate whitespace-nowrap transition-opacity duration-150",
        collapsed ? "opacity-0" : "opacity-100 delay-75",
      )}
    >
      {text}
    </span>
  );

  return (
    <aside
      className={cn(
        "flex h-full min-h-0 min-w-0 shrink-0 flex-col overflow-hidden border-r border-border bg-sidebar transition-[width] duration-200 ease-out will-change-[width] lg:h-dvh lg:max-h-dvh",
        className,
      )}
      style={fullWidth ? undefined : { width: collapsed ? SIDEBAR_RAIL_WIDTH : SIDEBAR_OPEN_WIDTH }}
    >
      {/* Same height as the top bar (3rem + its 1px border) so both lines meet. */}
      <div className="flex h-[calc(3rem+1px)] shrink-0 items-center gap-2 border-b border-border pl-[1.125rem] pr-2">
        <Link
          href="/dashboard"
          onClick={() => onNavigate?.()}
          className="flex min-w-0 flex-1 items-center"
          aria-label={t("nav.brandTitle")}
          title={t("nav.brandTitle")}
        >
          {collapsed ? (
            <VrozexMark decorative className="size-7 text-sidebar-foreground" />
          ) : (
            <VrozexWordmark decorative className="h-5 w-auto max-w-full text-sidebar-foreground" />
          )}
        </Link>
        {onTogglePinned ? (
          <button
            type="button"
            aria-label={pinLabel}
            aria-pressed={pinned}
            title={pinLabel}
            onClick={onTogglePinned}
            tabIndex={collapsed ? -1 : 0}
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-opacity duration-150 hover:bg-muted hover:text-foreground",
              collapsed ? "pointer-events-none opacity-0" : "opacity-100",
              pinned && "text-primary",
            )}
          >
            {pinned ? <PinOff className="size-4" aria-hidden /> : <Pin className="size-4" aria-hidden />}
          </button>
        ) : null}
      </div>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden overscroll-contain p-1.5" aria-label="Main">
        {nav.map(({ href, labelKey, icon: Icon }) => {
          const active =
            href === "/stock"
              ? pathname === "/stock" || pathname.startsWith("/stock/")
              : pathname === href || pathname.startsWith(`${href}/`);
          const text = t(labelKey);
          return (
            <Link
              key={href}
              href={href}
              title={collapsed ? text : undefined}
              aria-label={text}
              onClick={() => onNavigate?.()}
              className={cn(
                "flex min-h-9 items-center gap-3 rounded-lg py-2 pl-5 pr-2 text-xs font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <Icon className="size-4 shrink-0 opacity-80" aria-hidden />
              {label(text)}
            </Link>
          );
        })}
        {isAdmin ? (
          <Link
            href="/admin/cache"
            title={collapsed ? t("admin.link") : undefined}
            aria-label={t("admin.link")}
            onClick={() => onNavigate?.()}
            className={cn(
              "mt-1 flex min-h-9 items-center gap-3 rounded-lg py-2 pl-5 pr-2 text-xs font-medium text-amber-400/90 transition-colors hover:bg-amber-500/10 hover:text-amber-300",
              pathname.startsWith("/admin") && "bg-amber-500/10 text-amber-300",
            )}
          >
            <ShieldCheck className="size-4 shrink-0 opacity-90" aria-hidden />
            {label(t("admin.link"))}
          </Link>
      
        ) : null}
      </nav>
            <div className="flex shrink-0 flex-col gap-0.5 border-t border-border p-1.5">
              <a
                href="https://ko-fi.com/vrozex"
                target="_blank"
                rel="noopener noreferrer"
                title={bg ? "vrozex е направен от Иван Горанов и Стилян Петров" : "vrozex is made by Ivan Goranov and Stelian Petrov"}
                aria-label={bg ? "Подкрепи vrozex в Ko-fi" : "Support vrozex on Ko-fi"}
                className="flex min-h-9 items-center gap-3 rounded-lg py-2 pl-5 pr-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              >
                <Coffee className="size-4 shrink-0 opacity-80" aria-hidden />
                {label(bg ? "Подкрепи vrozex" : "Support vrozex")}
                <ArrowUpRight
                  className={cn(
                    "ml-auto size-3.5 shrink-0 opacity-60 transition-opacity duration-150",
                    collapsed && "opacity-0",
                  )}
                  aria-hidden
                />
              </a>
              <a
                href={vrozexStudioUrl("invest_sidebar")}
                target="_blank"
                rel="noopener noreferrer"
                title={collapsed ? "Studio" : undefined}
                aria-label="Studio"
                className="flex min-h-9 items-center gap-3 rounded-lg py-2 pl-5 pr-2 text-xs font-medium text-orange-600 transition-colors hover:bg-orange-500/10 hover:text-orange-700 dark:text-orange-300 dark:hover:text-orange-200"
              >
                <VrozexMark decorative className="size-4 shrink-0" />
                {label("Studio")}
                <ArrowUpRight
                  className={cn(
                    "ml-auto size-3.5 shrink-0 opacity-60 transition-opacity duration-150",
                    collapsed && "opacity-0",
                  )}
                  aria-hidden
                />
              </a>
              <Link
                href="/settings"
                title={collapsed ? t("nav.settings") : undefined}
                aria-label={t("nav.settings")}
                onClick={() => onNavigate?.()}
                className={cn(
                  "flex min-h-9 items-center gap-3 rounded-lg py-2 pl-5 pr-2 text-xs font-medium transition-colors",
                  pathname === "/settings" || pathname.startsWith("/settings/")
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <Settings className="size-4 shrink-0 opacity-80" aria-hidden />
                {label(t("nav.settings"))}
              </Link>
            </div>
      <div
        className={cn(
          "whitespace-nowrap border-t border-border p-2 text-[10px] leading-snug text-muted-foreground transition-opacity duration-150",
          collapsed ? "opacity-0" : "opacity-100",
        )}
        aria-hidden={collapsed}
      >
        {t("nav.footer")}
      </div>
    </aside>
  );
}
