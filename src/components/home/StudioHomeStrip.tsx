import { vrozexStudioUrl } from "@/lib/studio";

/**
 * Self-promo strip for the vrozex studio, shown under the homepage tools grid.
 * Copy is intentionally in Bulgarian: it qualifies Sofia small-business
 * owners (the studio's audience) and reads as a sister-brand note, not as
 * part of the investing tools above it. It sits below the grid so it never
 * competes with the tool cards or the hero calls to action.
 */
export function StudioHomeStrip() {
  const studioUrl = vrozexStudioUrl("invest_home_strip");
  return (
    <section
      aria-labelledby="studio-home-strip-heading"
      className="mt-6 rounded-2xl border border-orange-400/30 bg-gradient-to-r from-orange-500/10 via-orange-500/[0.04] to-transparent p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-600 dark:text-orange-300">
            vrozex studio
          </p>
          <h2
            id="studio-home-strip-heading"
            className="mt-2 text-lg font-semibold leading-snug text-foreground sm:text-xl"
          >
            Харесва ли ви как работи vrozex? Правим такива сайтове за малък бизнес в София.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Онлайн записване, поръчки и CRM за салони, ресторанти и клиники — от 190 €.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
          <a
            href={studioUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-400 px-4 py-2 text-sm font-semibold text-neutral-950 transition hover:bg-orange-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            Вижте студиото <span aria-hidden="true">↗</span>
          </a>
          <a
            href={`${studioUrl}#contact`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-orange-500/40 px-4 py-2 text-sm font-medium text-orange-700 transition hover:bg-orange-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 dark:text-orange-200"
          >
            Запазете 10-минутен разговор
          </a>
        </div>
      </div>
    </section>
  );
}
