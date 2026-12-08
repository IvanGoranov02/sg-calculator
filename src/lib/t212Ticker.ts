import crossListingLogos from "@/lib/data/euCrossListingLogos.json";

/**
 * Map Trading 212 instrument tickers (e.g. AAPL_US_EQ, MSFTd_EQ, BPl_EQ) to Yahoo-style symbols.
 *
 * T212 appends a lowercase exchange letter before `_EQ` (l = London, d = Xetra, a = Amsterdam, …)
 * or a `_US`-style country code for US listings. German venues often truncate symbols to 3 chars
 * on Yahoo (MSFT → MSF.DE, AMZN → AMZ.DE). US companies on EU exchanges use a different listing
 * ticker than Nasdaq — those must stay distinct so both legs appear in Holdings.
 */

/** Lowercase exchange letter (before `_EQ`) → Yahoo suffix. */
const T212_EXCHANGE_SUFFIX: Record<string, string> = {
  a: ".AS", // Amsterdam
  b: ".BR", // Brussels
  c: ".CO", // Copenhagen
  d: ".DE", // Xetra / Deutsche Börse
  e: ".MC", // Madrid
  f: ".F", // Frankfurt
  h: ".HE", // Helsinki
  i: ".IR", // Dublin
  l: ".L", // London
  m: ".MI", // Milan
  o: ".OL", // Oslo
  p: ".PA", // Paris
  s: ".SW", // Swiss
  t: ".TO", // Toronto
  v: ".VI", // Vienna
  w: ".WA", // Warsaw
  x: ".ST", // Stockholm
};

/** ISO country code from `_US_EQ` / `_DE_EQ` tickers → Yahoo suffix (empty = US/Nasdaq). */
const T212_COUNTRY_YAHOO_SUFFIX: Record<string, string | null> = {
  US: null,
  UK: ".L",
  GB: ".L",
  DE: ".DE",
  NL: ".AS",
  FR: ".PA",
  CH: ".SW",
  IT: ".MI",
  ES: ".MC",
  SE: ".ST",
  NO: ".OL",
  DK: ".CO",
  FI: ".HE",
  BE: ".BR",
  AT: ".VI",
  IE: ".IR",
  PT: ".LS",
  CA: ".TO",
  AU: ".AX",
  HK: ".HK",
  JP: ".T",
};

const T212_COUNTRY_CODES = new Set(Object.keys(T212_COUNTRY_YAHOO_SUFFIX));

function pushUnique(out: string[], sym: string) {
  const x = sym.trim().toUpperCase();
  if (!x || out.includes(x)) return;
  out.push(x);
}

/**
 * Known German Yahoo symbols where generic 3-char truncation is wrong, or the
 * Xetra ticker is a local code rather than the US symbol (AAPL → APC.DE).
 */
const GERMAN_YAHOO_SYMBOL_OVERRIDES: Record<string, string[]> = {
  FB2A: ["FB2A.DE", "FB2A.F", "FB2AD.XC", "FB2AD.XD"],
  // Meta on Xetra trades as FB2A; META.* / MET.* are stale or missing on Yahoo.
  META: ["FB2A.DE", "FB2A.F", "FB2AD.XC", "FB2AD.XD"],
  // Alphabet Class A on Xetra trades as ABEA; generic ABE.* is a different ~€8 instrument.
  ABEA: ["ABEA.DE", "ABEA.F", "ABEAD.XC"],
  ABEC: ["ABEC.DE", "ABEC.F"],
  GOOGL: ["ABEA.DE", "ABEA.F", "ABEAD.XC"],
  GOOG: ["ABEC.DE", "ABEC.F"],
  // Uber on Xetra keeps the full UBER ticker; generic UBE.* is a different instrument.
  UBER: ["UBER.DE", "UBER.F"],
  // US names whose Xetra ticker is not the 3-char US prefix.
  AAPL: ["APC.DE", "APC.F"],
  APC: ["APC.DE", "APC.F"],
  TSLA: ["TL0.DE", "TL0.F"],
  TL0: ["TL0.DE", "TL0.F"],
  NFLX: ["NFC.DE", "NFC.F"],
  NFC: ["NFC.DE", "NFC.F"],
  INTC: ["INL.DE", "INL.F"],
  PYPL: ["2PP.DE", "2PP.F"],
  KO: ["CCC3.DE", "CCC3.F"],
  CCC3: ["CCC3.DE", "CCC3.F"],
};

/**
 * EU listing symbol → US composite ticker for FMP logos.
 * Built from every US-ISIN common stock on Xetra plus that ISIN's other EU venue symbols.
 * Keys are omitted when they equal the US ticker. The map is venue-gated: bare US
 * tickers are not rewritten. Collisions with a different US company (Xetra "BAC" is
 * Verizon, US "BAC" is Bank of America) live in `ambiguousGermanToUs` and apply only
 * on German venues. WDP → DIS is German-only (Euronext WDP is Warehouses De Pauw).
 */
const EU_LISTING_TO_US_LOGO: Record<string, string> = crossListingLogos.euToUs;
const AMBIGUOUS_GERMAN_TO_US_LOGO: Record<string, string> = crossListingLogos.ambiguousGermanToUs;
const ISIN_TO_US_LOGO: Record<string, string> = crossListingLogos.isinToUs;
const LOGO_DO_NOT_STUB = new Set(crossListingLogos.doNotStub);
const CROSS_LISTED_US_TICKERS = new Set(Object.values(ISIN_TO_US_LOGO));

export type UsLogoResolveOptions = {
  /** True for Xetra/Frankfurt symbols (.DE/.F or T212 `d`/`f`). Enables mnemonic collisions. */
  germanVenue?: boolean;
  /** True for any EU/local listing suffix or non-US T212 venue. */
  euVenue?: boolean;
};

/**
 * Letter Xetra mnemonics that tests and holdings pass without a venue suffix.
 * Live US symbols (EWG, FAS, FB, NVD, WDP, …) are intentionally absent.
 */
const BARE_XETRA_LETTER_ALIAS = new Set(["ABEA", "ABEC", "AMZ", "APC", "INL", "MSF", "NFC"]);

/**
 * Xetra codes that are a different company on other EU venues.
 * WDP is Disney on Xetra and Warehouses De Pauw on Euronext.
 */
const GERMAN_ONLY_EU_LOGO = new Set(["WDP"]);

function isBareLogoAlias(base: string): boolean {
  if (/[0-9]/.test(base)) return true;
  return BARE_XETRA_LETTER_ALIAS.has(base);
}

/**
 * Resolve a normalized ticker (no exchange suffix) or ISIN to the US primary symbol for FMP logos.
 * The cross-listing map applies to EU/local venues and to explicit local codes (digits or the
 * small Xetra letter allowlist). Bare US ETFs and tickers that already have an FMP logo stay put.
 */
export function usPrimarySymbolForLogo(
  normalizedBase: string,
  opts?: UsLogoResolveOptions,
): string {
  const base = normalizedBase.trim().toUpperCase();
  if (!base) return base;

  const fromIsin = ISIN_TO_US_LOGO[base];
  if (fromIsin) return fromIsin;

  const german = Boolean(opts?.germanVenue);
  const eu = german || Boolean(opts?.euVenue);

  // T212 uppercases the Xetra letter on 3-char mnemonics (APCd → APCD, NFCd → NFCD).
  // Do not strip that off German venues: NVDD is the Direxion NVDA bear ETF, not Nvidia.
  if (/^[A-Z0-9]{3}D$/.test(base) && !LOGO_DO_NOT_STUB.has(base)) {
    const prefix = base.slice(0, -1);
    const prefixAllowed = german || BARE_XETRA_LETTER_ALIAS.has(prefix);
    if (prefixAllowed && !(GERMAN_ONLY_EU_LOGO.has(prefix) && !german)) {
      const fromLocal =
        EU_LISTING_TO_US_LOGO[prefix] || (german ? AMBIGUOUS_GERMAN_TO_US_LOGO[prefix] : undefined);
      if (fromLocal) return fromLocal;
    }
  }

  const direct = EU_LISTING_TO_US_LOGO[base];
  if (direct && !(GERMAN_ONLY_EU_LOGO.has(base) && !german)) {
    if (eu || isBareLogoAlias(base)) return direct;
  }

  if (german) {
    const germanAlias = AMBIGUOUS_GERMAN_TO_US_LOGO[base];
    if (germanAlias) return germanAlias;
  }

  // The symbol is the US listing itself (GILD, CRWD, BAC, GIS).
  if (CROSS_LISTED_US_TICKERS.has(base)) return base;

  // SEC tickers that look like a local code plus T212's uppercased "d" (PRLD, KOD).
  if (LOGO_DO_NOT_STUB.has(base)) return base;

  // Legacy uppercase Xetra stub: FB2AD, MSFTD, AAPLD (US ticker or mnemonic + D).
  if (isUppercaseXetraStub(base)) {
    const stripped = base.slice(0, -1);
    const strippedAllowed =
      german ||
      /[0-9]/.test(stripped) ||
      BARE_XETRA_LETTER_ALIAS.has(stripped) ||
      CROSS_LISTED_US_TICKERS.has(stripped);
    if (strippedAllowed && !(GERMAN_ONLY_EU_LOGO.has(stripped) && !german)) {
      const fromStub =
        EU_LISTING_TO_US_LOGO[stripped] ||
        (german ? AMBIGUOUS_GERMAN_TO_US_LOGO[stripped] : undefined) ||
        (CROSS_LISTED_US_TICKERS.has(stripped) ? stripped : undefined);
      if (fromStub) return fromStub;
    }
  }

  return base;
}

const EUR_LISTING_SUFFIX =
  /\.(DE|PA|AS|MI|F|BR|VI|ST|OL|SW|XC|XD|DU|HM|MU|BE|MC|LS|IC|WA|CO|IR|AT|HA|HE)$/i;

const OTHER_NON_US_LISTING_SUFFIX = /\.(TO|HK|AX|T|KS|TW|SI|NZ|SA|MX)$/i;

/**
 * US composite ticker when this base is an explicit EU cross-listing of a US issuer.
 * Matching the letters of a US ticker is not enough: ALV.DE is Allianz, while ALV
 * in the US-ticker set is Autoliv. MSFT.DE qualifies because the Xetra mnemonic MSF
 * maps back to MSFT.
 */
function usPrimaryForEuListing(base: string, german: boolean): string | null {
  const fromIsin = ISIN_TO_US_LOGO[base];
  if (fromIsin) return fromIsin;

  if (/^[A-Z0-9]{3}D$/.test(base) && !LOGO_DO_NOT_STUB.has(base)) {
    const prefix = base.slice(0, -1);
    const prefixAllowed = german || BARE_XETRA_LETTER_ALIAS.has(prefix);
    if (prefixAllowed && !(GERMAN_ONLY_EU_LOGO.has(prefix) && !german)) {
      const fromLocal =
        EU_LISTING_TO_US_LOGO[prefix] || (german ? AMBIGUOUS_GERMAN_TO_US_LOGO[prefix] : undefined);
      if (fromLocal) return fromLocal;
    }
  }

  const direct = EU_LISTING_TO_US_LOGO[base];
  if (direct && !(GERMAN_ONLY_EU_LOGO.has(base) && !german)) return direct;

  if (german) {
    const alias = AMBIGUOUS_GERMAN_TO_US_LOGO[base];
    if (alias) return alias;
  }

  // US ticker on its own EU line (MSFT.DE). Only when a known local mnemonic maps
  // back to this ticker — not when a European name happens to reuse the letters.
  if (german) {
    const override = GERMAN_YAHOO_SYMBOL_OVERRIDES[base];
    const local = override?.[0]?.split(".")[0];
    if (local) {
      const mapped = EU_LISTING_TO_US_LOGO[local] || AMBIGUOUS_GERMAN_TO_US_LOGO[local];
      if (mapped === base) return base;
    }
  }
  if (base.length > 3 && !/[0-9]/.test(base)) {
    const short = base.slice(0, 3);
    if (!(GERMAN_ONLY_EU_LOGO.has(short) && !german)) {
      if (EU_LISTING_TO_US_LOGO[short] === base) return base;
    }
    if (german && AMBIGUOUS_GERMAN_TO_US_LOGO[short] === base) return base;
  }

  return null;
}

/** US listing of a US company traded on an EU/UK line (NVD.DE → NVDA); null otherwise. */
export function usListingForEuYahooSymbol(symbol: string): string | null {
  const upper = symbol.trim().toUpperCase();
  const dot = upper.lastIndexOf(".");
  if (dot <= 0) return null;
  const german = /\.(DE|F|DU|HM|MU|BE|HA|XC|XD)$/i.test(upper);
  const eu = german || EUR_LISTING_SUFFIX.test(upper) || /\.L$/i.test(upper);
  if (!eu) return null;
  return usPrimaryForEuListing(upper.slice(0, dot), german);
}

/**
 * True when dividends on this symbol are US-source: a bare US ticker (including
 * share classes such as BRK.B), or an EU/UK line that the cross-listing map
 * identifies as a US issuer (MSF.DE, MSFT.DE). Local names that only share a
 * US ticker's letters (ALV.DE, MRK.DE, MC.PA) stay false.
 */
export function isUsSourceDividendSymbol(symbol: string): boolean {
  const raw = symbol.trim();
  if (!raw) return false;
  const upper = raw.toUpperCase();

  // Keep the original ticker: T212's exchange letter is lowercase (SAPd_EQ).
  if (/_EQ$/i.test(raw)) {
    const parsed = parseT212Ticker(raw);
    if (!parsed.base) return false;
    if (!parsed.isNonUsListing) return true;
    const german = parsed.yahooSuffix === ".DE" || parsed.yahooSuffix === ".F";
    return usPrimaryForEuListing(parsed.base, german) != null;
  }

  const dot = upper.lastIndexOf(".");
  if (dot <= 0) return true;

  const german = /\.(DE|F|DU|HM|MU|BE|HA|XC|XD)$/i.test(upper);
  const eu = german || EUR_LISTING_SUFFIX.test(upper) || /\.L$/i.test(upper);
  if (!eu) return !OTHER_NON_US_LISTING_SUFFIX.test(upper);

  return usPrimaryForEuListing(upper.slice(0, dot), german) != null;
}

const VENUE_LABEL: Record<string, string> = {
  ".DE": "Xetra",
  ".F": "Frankfurt",
  ".L": "LSE",
  ".AS": "Amsterdam",
  ".PA": "Paris",
  ".SW": "Swiss",
  ".MI": "Milan",
  ".MC": "Madrid",
  ".BR": "Brussels",
  ".VI": "Vienna",
  ".ST": "Stockholm",
  ".OL": "Oslo",
  ".HE": "Helsinki",
  ".IR": "Dublin",
  ".LS": "Lisbon",
  ".TO": "Toronto",
  ".AX": "ASX",
  ".HK": "HKEX",
  ".T": "Tokyo",
  ".WA": "Warsaw",
  ".CO": "Copenhagen",
};

/** Yahoo symbols for German listings (Xetra / Frankfurt), including 3-char truncation. */
export function germanListingYahooSymbols(base: string): string[] {
  const b = base.trim().toUpperCase();
  if (!b) return [];
  const override = GERMAN_YAHOO_SYMBOL_OVERRIDES[b];
  if (override) {
    const out: string[] = [];
    for (const sym of override) pushUnique(out, sym);
    return out;
  }
  const out: string[] = [];
  // Do not truncate tickers with digits (FB2A → FB2.* is invalid on Yahoo).
  if (b.length > 3 && !/[0-9]/.test(b)) {
    const short = b.slice(0, 3);
    pushUnique(out, `${short}.DE`);
    pushUnique(out, `${short}.F`);
  }
  pushUnique(out, `${b}.DE`);
  pushUnique(out, `${b}.F`);
  return out;
}

function listingSymbolsForExchange(base: string, yahooSuffix: string): string[] {
  const b = base.trim().toUpperCase().replace(/_/g, "-");
  if (!b) return [];
  const out: string[] = [];
  if (yahooSuffix === ".DE" || yahooSuffix === ".F") {
    // German venues often use a 3-char prefix on Yahoo (MSFT → MSF.DE).
    for (const g of germanListingYahooSymbols(b)) pushUnique(out, g);
  } else {
    pushUnique(out, `${b}${yahooSuffix}`);
  }
  return out;
}

export type T212ParsedTicker = {
  /** Base symbol with underscores → hyphens, no exchange/country suffix. */
  base: string;
  /** Yahoo suffix from exchange letter, e.g. ".DE", ".L", or null for US / unknown. */
  yahooSuffix: string | null;
  /** True when the T212 ticker clearly refers to a non-US listing. */
  isNonUsListing: boolean;
};

/** True when a T212 body looks like a legacy uppercase Xetra stub (`UBERD`, `NFLXD`). */
export function isUppercaseXetraStub(body: string): boolean {
  const u = body.trim().toUpperCase();
  // 4+ char US root + trailing D, e.g. UBERD / AAPLD. 3-char GOLD stays untouched.
  return /^[A-Z0-9]{4,}D$/.test(u);
}

/** Parse a T212 API ticker into base symbol and listing hints. */
export function parseT212Ticker(ticker: string): T212ParsedTicker {
  const t = ticker.trim();
  if (!t) return { base: "", yahooSuffix: null, isNonUsListing: false };

  let body = t.replace(/_EQ$/i, "");
  let yahooSuffix: string | null = null;
  let isNonUsListing = false;
  let countryCodeConsumed = false;

  const countryMatch = body.match(/^(.+)_([A-Z]{2})$/i);
  if (countryMatch) {
    const code = countryMatch[2].toUpperCase();
    if (T212_COUNTRY_CODES.has(code)) {
      body = countryMatch[1];
      countryCodeConsumed = true;
      if (code !== "US") {
        isNonUsListing = true;
        const mapped = T212_COUNTRY_YAHOO_SUFFIX[code];
        if (mapped) yahooSuffix = mapped;
      }
    }
  }

  const last = body.slice(-1);
  if (/[a-z]/.test(last)) {
    const mapped = T212_EXCHANGE_SUFFIX[last];
    if (mapped) {
      body = body.slice(0, -1);
      yahooSuffix = mapped;
      isNonUsListing = true;
    }
  }

  // Legacy uppercase Xetra stubs (FB2AD_EQ, NFLXD_EQ). Skip when _US/_DE was already parsed (GILD_US_EQ).
  const upperBody = body.toUpperCase();
  if (!isNonUsListing && !countryCodeConsumed && isUppercaseXetraStub(upperBody)) {
    body = body.slice(0, -1);
    yahooSuffix = ".DE";
    isNonUsListing = true;
  }

  const base = body.replace(/_/g, "-").toUpperCase();
  return { base, yahooSuffix, isNonUsListing };
}

/**
 * Ordered Yahoo symbol candidates for a T212 ticker (most specific first).
 * Pass `holdingCurrency` to rank same-currency listings ahead of ADR/US fallbacks.
 */
export function t212TickerToYahooCandidates(
  ticker: string,
  holdingCurrency?: string | null,
): string[] {
  const { base, yahooSuffix, isNonUsListing } = parseT212Ticker(ticker);
  if (!base) return [];

  const out: string[] = [];
  if (yahooSuffix) {
    for (const s of listingSymbolsForExchange(base, yahooSuffix)) pushUnique(out, s);
  }
  // Keep the listing-specific identity even when truncation is preferred for quotes.
  if (isNonUsListing && yahooSuffix) {
    pushUnique(out, `${base}${yahooSuffix}`);
  }
  pushUnique(out, base);

  // Legacy stub without exchange letter but with -EQ in stored Yahoo key.
  if (base.endsWith("A") && base.length >= 5) {
    pushUnique(out, `${base.slice(0, -1)}.AS`);
  }

  if (!isNonUsListing) {
    for (const suf of [".DE", ".L", ".PA", ".AS", ".SW", ".MI", ".F"]) {
      pushUnique(out, `${base}${suf}`);
    }
    if (base.length > 2 && /[A-Z]D$/.test(base)) {
      pushUnique(out, base.slice(0, -1));
    }
  }

  const want = holdingCurrency?.trim().toUpperCase().slice(0, 3);
  if (!want || want === "USD") return out;

  const prefer = new Set<string>();
  const rest: string[] = [];
  for (const sym of out) {
    if (
      (want === "EUR" && EUR_LISTING_SUFFIX.test(sym)) ||
      (want === "GBP" && /\.L$/i.test(sym)) ||
      (want === "CHF" && /\.SW$/i.test(sym))
    ) {
      prefer.add(sym);
    } else {
      rest.push(sym);
    }
  }
  return [...prefer, ...rest.filter((s) => !prefer.has(s))];
}

/**
 * Stored portfolio Yahoo key for a T212 ticker.
 * Non-US listings always keep an exchange suffix so Nasdaq and EU legs do not collide.
 */
export function t212TickerToYahoo(ticker: string): string {
  const { base, yahooSuffix, isNonUsListing } = parseT212Ticker(ticker);
  if (!base) {
    return ticker.trim().replace(/_EQ$/i, "").replace(/_/g, "-").toUpperCase();
  }
  if (isNonUsListing) {
    const suffix = yahooSuffix ?? ".DE";
    // Prefer known local Xetra codes (AAPL → APC.DE). Otherwise keep the full
    // T212 base + venue so Nasdaq `MSFT` and Xetra `MSFT.DE` stay two rows.
    const override = GERMAN_YAHOO_SYMBOL_OVERRIDES[base];
    if (override?.[0]) return override[0].toUpperCase();
    return `${base}${suffix}`.toUpperCase();
  }
  const candidates = t212TickerToYahooCandidates(ticker);
  return candidates[0] ?? base;
}

/**
 * Listing currency for Yahoo quote resolution (instrument listing, not wallet/account).
 * Using wallet currency here mis-ranks US tickers toward EU listings (e.g. META → FB2A.DE).
 */
export function t212QuoteCurrency(symbolT212: string | null, fallback = "USD"): string {
  if (!symbolT212) return fallback.trim().toUpperCase().slice(0, 3) || "USD";
  const parsed = parseT212Ticker(symbolT212);
  if (!parsed.isNonUsListing) return "USD";
  const suf = parsed.yahooSuffix;
  if (suf === ".L") return "GBP";
  if (suf === ".SW") return "CHF";
  if (suf === ".TO") return "CAD";
  if (suf === ".AX") return "AUD";
  if (suf === ".HK") return "HKD";
  if (suf === ".T") return "JPY";
  if (
    suf === ".DE" ||
    suf === ".F" ||
    suf === ".PA" ||
    suf === ".AS" ||
    suf === ".MI" ||
    suf === ".VI" ||
    suf === ".ST" ||
    suf === ".OL" ||
    suf === ".HE" ||
    suf === ".HA" ||
    suf === ".IR" ||
    suf === ".BR" ||
    suf === ".MC" ||
    suf === ".LS" ||
    suf === ".CO" ||
    suf === ".WA"
  ) {
    return "EUR";
  }
  const fb = fallback.trim().toUpperCase().slice(0, 3);
  return fb || "USD";
}

/** Short venue label for Holdings (Nasdaq vs Xetra, etc.). */
export function t212ListingVenueLabel(symbolT212: string | null | undefined): string | null {
  if (!symbolT212?.trim()) return null;
  const parsed = parseT212Ticker(symbolT212);
  if (!parsed.base) return null;
  if (!parsed.isNonUsListing) return "Nasdaq";
  if (parsed.yahooSuffix && VENUE_LABEL[parsed.yahooSuffix]) return VENUE_LABEL[parsed.yahooSuffix];
  return "EU";
}
