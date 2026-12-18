/** Public studio site. Structured data uses this URL, with no tracking parameters. */
export const VROZEX_STUDIO_ORIGIN = "https://web.vrozex.com";

export const VROZEX_CONTACT_EMAIL = "contact@vrozex.com";

/** What the studio builds. Facts only: no prices and no performance claims. */
export const VROZEX_STUDIO_DESCRIPTION =
  "Websites, online booking and ordering systems, and custom software for small businesses in Bulgaria.";

export const ABOUT_PAGE_DESCRIPTION =
  "vrozex builds this investing app. The same brand also builds websites, online booking and ordering systems, and custom software for small businesses in Bulgaria.";

export type StudioCampaign = "invest_footer" | "invest_about" | "invest_settings" | "invest_home_strip";

/** Referral link from the investing app to the studio site. */
export function vrozexStudioUrl(campaign: StudioCampaign): string {
  return `${VROZEX_STUDIO_ORIGIN}/?utm_source=vrozex.com&utm_medium=referral&utm_campaign=${campaign}`;
}
