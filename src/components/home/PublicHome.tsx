"use client";

import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { StudioHomeStrip } from "./StudioHomeStrip";

const TOOLS = [
  { href: "/stock", label: "nav.stockAnalysis", detail: "home.stock" },
  { href: "/dividend-calculator", label: "nav.dividendCalculator", detail: "home.dividends" },
  { href: "/dcf-calculator", label: "nav.dcfCalculator", detail: "home.dcf" },
  { href: "/compare", label: "nav.compare", detail: "home.compare" },
  { href: "/events", label: "nav.events", detail: "home.events" },
  { href: "/superinvestors", label: "nav.superinvestors", detail: "home.investors" },
  { href: "/reads", label: "nav.reads", detail: "home.reads" },
  { href: "/dashboard", label: "nav.dashboard", detail: "home.dashboard" },
] as const;

/** Public landing. Copy comes from i18n; the server snapshot is English. */
export function PublicHome() {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <header className="max-w-3xl space-y-4">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t("meta.title")}
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("meta.description")}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/stock" className={buttonVariants({ size: "lg" })}>
            {t("nav.stockAnalysis")}
          </Link>
          <Link href="/login" className={buttonVariants({ variant: "outline", size: "lg" })}>
            {t("header.signIn")}
          </Link>
        </div>
      </header>
      <section className="space-y-3" aria-labelledby="home-tools">
        <h2 id="home-tools" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("home.tools")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {TOOLS.map((tool) => (
            <li key={tool.href}>
              <Link
                href={tool.href}
                className="block h-full rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-emerald-500/30 hover:bg-muted/40"
              >
                <span className="block font-medium text-foreground">{t(tool.label)}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{t(tool.detail)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <StudioHomeStrip />
    </div>
  );
}
