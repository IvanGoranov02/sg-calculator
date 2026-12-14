"use client";

import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/LocaleProvider";
import { VROZEX_CONTACT_EMAIL, vrozexStudioUrl } from "@/lib/studio";

/** Public about page. Copy comes from i18n; the server snapshot is English. */
export function AboutPageView() {
  const { t } = useI18n();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <header className="space-y-3">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t("about.title")}
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("about.lead")}</p>
      </header>
      <section
        className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm"
        aria-labelledby="about-studio"
      >
        <h2 id="about-studio" className="text-base font-medium text-foreground">
          {t("about.studioTitle")}
        </h2>
        <p className="text-sm text-muted-foreground sm:text-base">{t("about.studioBody")}</p>
        <p className="text-sm">
          <a
            href={`mailto:${VROZEX_CONTACT_EMAIL}`}
            className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            {VROZEX_CONTACT_EMAIL}
          </a>
        </p>
        <a
          href={vrozexStudioUrl("invest_about")}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ size: "lg" })}
        >
          {t("about.cta")}
        </a>
      </section>
    </div>
  );
}
