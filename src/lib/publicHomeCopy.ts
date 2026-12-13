/**
 * Public homepage copy. English is the default locale (html lang and the
 * server snapshot). Bulgarian is the same page when the visitor picks BG.
 * Neither string may name a person.
 */
export const PUBLIC_HOME_COPY = {
  en: {
    title: "vrozex — portfolio, dividends, and stock analysis",
    description:
      "Portfolio, dividends, and stock analysis in one place. Value, performance, upcoming payouts, DCF, and company fundamentals on vrozex.",
  },
  bg: {
    title: "vrozex — портфолио, дивиденти и анализ на акции",
    description:
      "Портфолио, дивиденти и анализ на акции на едно място. Стойност, доходност, предстоящи дивиденти, DCF и фундамент на компаниите.",
  },
} as const;
