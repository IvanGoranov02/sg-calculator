/**
 * Operator identity and the storage inventory the legal pages render.
 *
 * ЕИК / BULSTAT, postal address, and phone are empty on purpose.
 * Do not invent them. The pages render a field only when it is non-empty.
 */

import { APPEARANCE_STORAGE_KEY } from "@/lib/appearance/appearance";
import { EVENTS_TAB_TTL_CACHE_KEY } from "@/lib/eventsTabTtlCache";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/messages";
import {
  ANALYTICS_OPTOUT_KEY,
  ANALYTICS_SESSION_KEY,
  ANALYTICS_VISITOR_KEY,
  CONSENT_STORAGE_KEY,
  TERMS_ACCEPT_COOKIE,
  VERCEL_ATTRIBUTION_KEY,
} from "@/lib/consent";
import { PORTFOLIO_DIVIDENDS_DAY_CACHE_KEY } from "@/lib/portfolioDividendsDayCache";
import { PORTFOLIO_HOLDINGS_TTL_CACHE_KEY } from "@/lib/portfolioHoldingsTtlCache";
import {
  DATE_FORMAT_STORAGE_KEY,
  DISPLAY_CURRENCY_STORAGE_KEY,
  SIDEBAR_PINNED_KEY,
  THEME_STORAGE_KEY,
} from "@/lib/preferences/preferences";
import { STOCK_RECENT_STORAGE_KEY } from "@/lib/stockRecentSearches";
import { WATCHLIST_SNAPSHOT_KEY } from "@/lib/watchlistSnapshot";
import { watchlistStorageKey } from "@/lib/watchlistStorage";

export const LEGAL_LAST_UPDATED = "2026-12-14";
/** Bumped when the terms change in a way that needs a new acceptance. */
export const TERMS_VERSION = "2026-12-14";

export const LEGAL_OPERATOR = {
  name: "Ivan Goranov",
  nameBg: "Иван Горанов",
  email: "contact@vrozex.com",
  site: "https://vrozex.com",
  siteName: "vrozex",
  /**
   * TODO: ЕИК / BULSTAT number once the registration is issued.
   * Leave "" until then. Never put a guessed number here.
   */
  bulstat: "",
  /**
   * TODO: postal address the operator wants published.
   * Leave "" until then. Never invent a street.
   */
  address: "",
  /**
   * TODO: phone number the operator wants published.
   * Leave "" until then. Never invent a number.
   */
  phone: "",
} as const;

export const LEGAL_PATHS = ["/terms", "/privacy", "/cookies", "/disclaimer"] as const;

export type AppLocale = "en" | "bg";

export type ContactLine = { label: string; value: string };

/** Lines that are safe to show. Empty registration, address, and phone are omitted. */
export function operatorContactLines(locale: AppLocale): ContactLine[] {
  const bg = locale === "bg";
  const bulstat = LEGAL_OPERATOR.bulstat.trim();
  const address = LEGAL_OPERATOR.address.trim();
  const phone = LEGAL_OPERATOR.phone.trim();
  const status = bulstat
    ? bg
      ? "Физическо лице, упражняващо свободна професия, София, България"
      : "A self-employed person (свободна професия) in Sofia, Bulgaria"
    : bg
      ? "Физическо лице, упражняващо свободна професия, в процес на вписване в регистър БУЛСТАТ, София, България"
      : "A self-employed person (свободна професия) in Sofia, Bulgaria, currently registering in the BULSTAT register";
  const lines: ContactLine[] = [
    { label: bg ? "Име" : "Name", value: bg ? LEGAL_OPERATOR.nameBg : LEGAL_OPERATOR.name },
    { label: bg ? "Качество" : "Status", value: status },
    { label: bg ? "Електронна поща" : "Email", value: LEGAL_OPERATOR.email },
    { label: bg ? "Уебсайт" : "Website", value: LEGAL_OPERATOR.site },
  ];
  if (bulstat) lines.push({ label: "ЕИК / БУЛСТАТ", value: bulstat });
  if (address) lines.push({ label: bg ? "Адрес" : "Address", value: address });
  if (phone) lines.push({ label: bg ? "Телефон" : "Phone", value: phone });
  return lines;
}

export function formatLegalDate(locale: AppLocale, iso = LEGAL_LAST_UPDATED): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  return new Intl.DateTimeFormat(locale === "bg" ? "bg-BG" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export type StorageKind = "cookie" | "localStorage" | "none";
export type StorageCategory = "necessary" | "statistics" | "cookieless";

export type StorageItem = {
  id: string;
  name: string;
  kind: StorageKind;
  provider: string;
  category: StorageCategory;
  /** Non-essential device storage. Must stay off until the person opts in. */
  requiresConsent: boolean;
  purposeEn: string;
  purposeBg: string;
  durationEn: string;
  durationBg: string;
};

const httpsNoteEn =
  "On https://vrozex.com the name uses this prefix. A non-HTTPS development host omits the prefix.";
const httpsNoteBg =
  "На https://vrozex.com името е с този префикс. На адрес без HTTPS (локална разработка) префиксът липсва.";

export const STORAGE_ITEMS: readonly StorageItem[] = [
  {
    id: "session",
    name: "__Secure-authjs.session-token",
    kind: "cookie",
    provider: "vrozex (Auth.js)",
    category: "necessary",
    requiresConsent: false,
    purposeEn: `Keeps you signed in. ${httpsNoteEn}`,
    purposeBg: `Задържа влязлото състояние. ${httpsNoteBg}`,
    durationEn: "Up to 30 days (the database session lifetime)",
    durationBg: "До 30 дни (срокът на сесията в базата)",
  },
  {
    id: "callback",
    name: "__Secure-authjs.callback-url",
    kind: "cookie",
    provider: "vrozex (Auth.js)",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Remembers which page to open after Google sign-in.",
    purposeBg: "Помни към коя страница да Ви върне след вход с Google.",
    durationEn: "Until sign-in finishes",
    durationBg: "До приключване на входа",
  },
  {
    id: "csrf",
    name: "__Host-authjs.csrf-token",
    kind: "cookie",
    provider: "vrozex (Auth.js)",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Stops another site from forging a sign-in request.",
    purposeBg: "Спира друг сайт да подправи заявка за вход.",
    durationEn: "Until sign-in finishes",
    durationBg: "До приключване на входа",
  },
  {
    id: "pkce",
    name: "__Secure-authjs.pkce.code_verifier",
    kind: "cookie",
    provider: "vrozex (Auth.js)",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Proves the Google sign-in was started by this browser.",
    purposeBg: "Доказва, че входът с Google е започнат от този браузър.",
    durationEn: "15 minutes",
    durationBg: "15 минути",
  },
  {
    id: "state",
    name: "__Secure-authjs.state",
    kind: "cookie",
    provider: "vrozex (Auth.js)",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Matches the Google redirect to the sign-in that started it.",
    purposeBg: "Свързва пренасочването от Google със започналия вход.",
    durationEn: "15 minutes",
    durationBg: "15 минути",
  },
  {
    id: "nonce",
    name: "__Secure-authjs.nonce",
    kind: "cookie",
    provider: "vrozex (Auth.js)",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "May be set during Google sign-in to check the identity token.",
    purposeBg: "Може да се постави при вход с Google, за проверка на токена за самоличност.",
    durationEn: "During sign-in, then removed",
    durationBg: "По време на входа, след което се изтрива",
  },
  {
    id: "terms-cookie",
    name: TERMS_ACCEPT_COOKIE,
    kind: "cookie",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Set only if you tick acceptance and continue with Google. Carries the terms version through Google's redirect. The value is the version date, not a tracking id.",
    purposeBg: "Поставя се само ако отметнете съгласието и продължите с Google. Пренася версията на общите условия през пренасочването. Стойността е датата на версията, не номер за проследяване.",
    durationEn: "1 hour",
    durationBg: "1 час",
  },
  {
    id: "locale",
    name: LOCALE_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Remembers English or Bulgarian.",
    purposeBg: "Помни избора между български и английски.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "theme",
    name: THEME_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Legacy light or dark flag, so an older visit still opens in the right mode.",
    purposeBg: "Стар запис за светъл или тъмен режим, за да се отвори правилно и по-старо посещение.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "appearance",
    name: APPEARANCE_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Remembers the theme, type size, accent, density, background, and motion choices. Needed for the site to look the way you set it.",
    purposeBg: "Помни темата, размера на текста, акцента, плътността, фона и движението. Нужен е, за да изглежда сайтът както сте го настроили.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "currency",
    name: DISPLAY_CURRENCY_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Remembers USD or EUR for portfolio display.",
    purposeBg: "Помни USD или EUR за показване на портфейла.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "date-format",
    name: DATE_FORMAT_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Remembers the date format you chose.",
    purposeBg: "Помни избрания формат на датата.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "sidebar",
    name: SIDEBAR_PINNED_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Remembers whether the desktop sidebar stays open.",
    purposeBg: "Помни дали страничното меню на голям екран стои отворено.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "watchlist",
    name: watchlistStorageKey(),
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Stores the watchlist on this browser. A signed-in watchlist is also kept in the database.",
    purposeBg: "Пази списъка за наблюдение в този браузър. При вход същият списък се пази и в базата.",
    durationEn: "Until you clear it or site data",
    durationBg: "Докато го изчистите или изчистите данните за сайта",
  },
  {
    id: "watchlist-snapshot",
    name: WATCHLIST_SNAPSHOT_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Last quotes for the watchlist, so the list can paint before a refresh.",
    purposeBg: "Последни котировки за списъка, за да се покаже преди опресняване.",
    durationEn: "Up to 7 days",
    durationBg: "До 7 дни",
  },
  {
    id: "recent",
    name: STOCK_RECENT_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Tickers you searched for on this browser.",
    purposeBg: "Тикери, които сте търсили в този браузър.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "holdings-cache",
    name: PORTFOLIO_HOLDINGS_TTL_CACHE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Short cache of your holdings so the portfolio can reopen without a full reload.",
    purposeBg: "Кратък кеш на позициите, за да се отвори портфейлът без пълно презареждане.",
    durationEn: "1 hour",
    durationBg: "1 час",
  },
  {
    id: "dividends-cache",
    name: PORTFOLIO_DIVIDENDS_DAY_CACHE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Dividend figures for the portfolio, reused for the local calendar day.",
    purposeBg: "Дивиденти за портфейла, ползвани отново през местния календарен ден.",
    durationEn: "Until the next local calendar day, or until you refresh",
    durationBg: "До следващия местен календарен ден или до опресняване",
  },
  {
    id: "events-cache",
    name: EVENTS_TAB_TTL_CACHE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Earnings and dividend dates for the symbols you follow, cached on this browser.",
    purposeBg: "Дати за отчети и дивиденти на следените символи, кеширани в този браузър.",
    durationEn: "24 hours",
    durationBg: "24 часа",
  },
  {
    id: "consent",
    name: CONSENT_STORAGE_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Stores your statistics choice so the banner does not ask on every page.",
    purposeBg: "Пази избора Ви за статистиката, за да не пита банерът на всяка страница.",
    durationEn: "Until you change it or clear site data",
    durationBg: "Докато го промените или изчистите данните за сайта",
  },
  {
    id: "optout",
    name: ANALYTICS_OPTOUT_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "necessary",
    requiresConsent: false,
    purposeEn: "Set only after an admin signs in on this browser, so that browser is left out of site statistics.",
    purposeBg: "Поставя се само след вход на администратор в този браузър, за да не влиза браузърът в статистиката.",
    durationEn: "Until you clear site data",
    durationBg: "Докато изчистите данните за сайта",
  },
  {
    id: "visitor",
    name: ANALYTICS_VISITOR_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "statistics",
    requiresConsent: true,
    purposeEn: "Random id so page views from this browser can be counted together. Not set until you accept statistics.",
    purposeBg: "Случаен номер, за да се броят заедно посещенията от този браузър. Не се записва, докато не приемете статистиката.",
    durationEn: "Until you reject statistics or clear site data. Server events that used it are kept up to 400 days.",
    durationBg: "Докато откажете статистиката или изчистите данните. Събитията на сървъра се пазят до 400 дни.",
  },
  {
    id: "session-id",
    name: ANALYTICS_SESSION_KEY,
    kind: "localStorage",
    provider: "vrozex",
    category: "statistics",
    requiresConsent: true,
    purposeEn: "Random visit id. A new one starts after 30 minutes without activity. Not set until you accept statistics.",
    purposeBg: "Случаен номер на посещение. Нов започва след 30 минути без действие. Не се записва, докато не приемете статистиката.",
    durationEn: "Until 30 minutes of inactivity, rejection, or clearing site data",
    durationBg: "До 30 минути бездействие, отказ или изчистване на данните",
  },
  {
    id: "va-attribution",
    name: VERCEL_ATTRIBUTION_KEY,
    kind: "localStorage",
    provider: "Vercel Web Analytics",
    category: "statistics",
    requiresConsent: true,
    purposeEn:
      "The Web Analytics script reads this key. It writes it only if the site calls identify or group. vrozex does not call those, so the key is not filled with an id. The script is loaded only after you accept statistics, because the read is still access to device storage. The script sets no cookie.",
    purposeBg:
      "Скриптът за уеб статистика на Vercel чете този ключ. Записва го само ако сайтът извика identify или group. vrozex не ги вика, така че ключът не се пълни с номер. Скриптът се зарежда само след приемане на статистиката, защото четенето пак е достъп до паметта на устройството. Бисквитка не се поставя.",
    durationEn: "Not written by this app. Removed if present when you reject statistics.",
    durationBg: "Това приложение не го записва. Ако го има, се маха при отказ от статистиката.",
  },
  {
    id: "vercel-web",
    name: "—",
    kind: "none",
    provider: "Vercel Web Analytics",
    category: "cookieless",
    requiresConsent: false,
    purposeEn:
      "Cookieless page counts. Vercel hashes the request for one day and does not store a cookie. Because the script also reads the localStorage key above, vrozex still waits for statistics consent before loading it. Paths such as portfolio, watchlist, dashboard, login, and admin are not sent.",
    purposeBg:
      "Броене на страници без бисквитка. Vercel хешира заявката за един ден и не пази бисквитка. Понеже скриптът чете и ключа в локалното хранилище по-горе, vrozex пак чака съгласие за статистика, преди да го зареди. Пътища като портфейл, списък, табло, вход и админ не се изпращат.",
    durationEn: "No cookie. Visitor hash discarded after 24 hours (Vercel).",
    durationBg: "Без бисквитка. Хешът на посетителя се изхвърля след 24 часа (Vercel).",
  },
  {
    id: "speed-insights",
    name: "—",
    kind: "none",
    provider: "Vercel Speed Insights",
    category: "cookieless",
    requiresConsent: false,
    purposeEn:
      "Page speed (Core Web Vitals). The production script at /_vercel/speed-insights/script.js does not set a cookie and does not use localStorage, sessionStorage, or IndexedDB. It loads without a consent banner. Private paths are not sent.",
    purposeBg:
      "Скорост на страниците (Core Web Vitals). Продуктовият скрипт на /_vercel/speed-insights/script.js не слага бисквитка и не ползва localStorage, sessionStorage или IndexedDB. Зарежда се без банер за съгласие. Личните пътища не се изпращат.",
    durationEn: "No information stored on the device by this script.",
    durationBg: "Скриптът не записва информация на устройството.",
  },
];

export type PurposeRow = {
  purposeEn: string;
  purposeBg: string;
  dataEn: string;
  dataBg: string;
  basisEn: string;
  basisBg: string;
  retentionEn: string;
  retentionBg: string;
};

export const PROCESSING_PURPOSES: readonly PurposeRow[] = [
  {
    purposeEn: "Account, sign-in, and keeping you signed in",
    purposeBg: "Акаунт, вход и задържане на влязлото състояние",
    dataEn: "Name, email, and profile photo from Google; session id; the time you accepted these terms",
    dataBg: "Име, електронна поща и снимка от Google; номер на сесия; моментът, в който сте приели тези условия",
    basisEn: "Contract, GDPR Art. 6(1)(b)",
    basisBg: "Договор, чл. 6, пар. 1, б. „б“ от GDPR",
    retentionEn: "Until you delete the account. The session cookie lasts up to 30 days.",
    retentionBg: "Докато изтриете акаунта. Бисквитката за сесията трае до 30 дни.",
  },
  {
    purposeEn: "Watchlist, portfolio, dividends, and monthly values you enter",
    purposeBg: "Списък за наблюдение, портфейл, дивиденти и месечни стойности, които въвеждате",
    dataEn: "Tickers, quantities, prices, currencies, notes, and dates you save",
    dataBg: "Тикери, количества, цени, валути, бележки и дати, които записвате",
    basisEn: "Contract, GDPR Art. 6(1)(b)",
    basisBg: "Договор, чл. 6, пар. 1, б. „б“ от GDPR",
    retentionEn: "Until you delete the row or the account",
    retentionBg: "Докато изтриете реда или акаунта",
  },
  {
    purposeEn: "Trading 212 sync, only if you connect a key",
    purposeBg: "Синхронизация с Trading 212, само ако свържете ключ",
    dataEn: "The API key and secret (encrypted at rest), account id, positions, cash summary, order history, and dividends returned by Trading 212",
    dataBg: "API ключът и тайната (шифровани в базата), номер на сметката, позиции, кеш, история на поръчки и дивиденти, върнати от Trading 212",
    basisEn: "Contract, GDPR Art. 6(1)(b)",
    basisBg: "Договор, чл. 6, пар. 1, б. „б“ от GDPR",
    retentionEn: "Until you disconnect the broker or delete the account",
    retentionBg: "Докато разкачите брокера или изтриете акаунта",
  },
  {
    purposeEn: "Show quotes, filings, calculators, and an optional AI note",
    purposeBg: "Показване на котировки, документи, калкулатори и по желание бележка от ИИ",
    dataEn: "The ticker you open. The AI prompt contains public figures and whether the note should be in Bulgarian or English. It does not contain your email.",
    dataBg: "Тикерът, който отваряте. Заявката към ИИ съдържа публични числа и дали бележката да е на български или английски. Не съдържа електронната Ви поща.",
    basisEn: "Contract, GDPR Art. 6(1)(b), for the page you asked to open",
    basisBg: "Договор, чл. 6, пар. 1, б. „б“ от GDPR, за страницата, която сте поискали",
    retentionEn: "Public market figures may be cached by symbol, not by your name. The AI reply is not stored as a profile.",
    retentionBg: "Публичните пазарни числа могат да се кешират по символ, не по Вашето име. Отговорът на ИИ не се пази като профил.",
  },
  {
    purposeEn: "Site statistics, only if you accept",
    purposeBg: "Статистика на сайта, само ако приемете",
    dataEn: "Random visitor and visit ids, page path, time on page, feature name, ticker on a stock page, referrer host, country code from the host, and a coarse device, browser, and OS from the user agent. If you are signed in, the event can include your account id.",
    dataBg: "Случайни номера на посетител и посещение, път на страницата, време на страницата, име на функция, тикер на страница за акция, хост на препращащия сайт, код на държава от хоста и грубо устройство, браузър и ОС от потребителския агент. Ако сте влезли, събитието може да включва номера на акаунта.",
    basisEn: "Consent, GDPR Art. 6(1)(a)",
    basisBg: "Съгласие, чл. 6, пар. 1, б. „а“ от GDPR",
    retentionEn: "400 days, then deleted. Rows tied to your account id are deleted when you delete the account.",
    retentionBg: "400 дни, след което се изтриват. Редовете с номера на акаунта се изтриват, когато изтриете акаунта.",
  },
  {
    purposeEn: "Page speed measurement",
    purposeBg: "Измерване на скоростта на страниците",
    dataEn: "A performance timing and the public page path, sent to Vercel. No cookie and no local storage id.",
    dataBg: "Време за зареждане и публичният път на страницата, изпратени към Vercel. Без бисквитка и без номер в локалното хранилище.",
    basisEn: "Legitimate interest in keeping the site usable, GDPR Art. 6(1)(f). You can object by blocking the script in your browser.",
    basisBg: "Легитимен интерес сайтът да остане използваем, чл. 6, пар. 1, б. „е“ от GDPR. Можете да възразите, като блокирате скрипта в браузъра.",
    retentionEn: "Vercel keeps Speed Insights data under its own product settings. This repository does not set a longer copy.",
    retentionBg: "Vercel пази данните за Speed Insights според настройките на продукта. Това хранилище не прави по-дълго копие.",
  },
  {
    purposeEn: "Security and abuse limits",
    purposeBg: "Сигурност и ограничаване на злоупотреба",
    dataEn: "IP address or account id, counted in memory on the server for a few minutes. Bot checks look at the user agent and request headers.",
    dataBg: "IP адрес или номер на акаунт, броен в паметта на сървъра за няколко минути. Проверката за ботове гледа потребителския агент и заглавките на заявката.",
    basisEn: "Legitimate interest in operating the service, GDPR Art. 6(1)(f)",
    basisBg: "Легитимен интерес да работи услугата, чл. 6, пар. 1, б. „е“ от GDPR",
    retentionEn: "Minutes, in the memory of one server instance. Not a profile.",
    retentionBg: "Минути, в паметта на един сървърен процес. Не е профил.",
  },
];

export type ProcessorRow = {
  name: string;
  roleEn: string;
  roleBg: string;
  dataEn: string;
  dataBg: string;
  placeEn: string;
  placeBg: string;
};

export const PROCESSORS: readonly ProcessorRow[] = [
  {
    name: "Supabase",
    roleEn: "Hosts the PostgreSQL database used by the app.",
    roleBg: "Хоства PostgreSQL базата, която приложението ползва.",
    dataEn: "Account, portfolio, watchlist, encrypted broker keys, and statistics events.",
    dataBg: "Акаунт, портфейл, списък, шифровани брокерски ключове и събития за статистика.",
    placeEn: "The region is chosen in the Supabase project. It is not written in this repository, so the operator must confirm it. If that region is outside the EEA, it is an international transfer.",
    placeBg: "Регионът се избира в проекта в Supabase. В това хранилище не е записан, затова операторът трябва да го потвърди. Ако регионът е извън ЕИП, прехвърлянето е към трета държава.",
  },
  {
    name: "Vercel, Inc.",
    roleEn: "Hosts the website, Web Analytics, and Speed Insights.",
    roleBg: "Хоства сайта, Web Analytics и Speed Insights.",
    dataEn: "IP address, user agent, and request logs as part of serving the site, plus the analytics described in the cookie policy.",
    dataBg: "IP адрес, потребителски агент и журнали на заявките при доставяне на сайта, плюс статистиката от политиката за бисквитки.",
    placeEn: "United States. Transfers rely on the provider's Standard Contractual Clauses and, where the provider is certified, the EU-US Data Privacy Framework.",
    placeBg: "Съединени щати. Прехвърлянето стъпва на стандартните договорни клаузи на доставчика и, ако е сертифициран, на Рамката за поверителност ЕС–САЩ.",
  },
  {
    name: "Google",
    roleEn: "Sign-in (Google account) and, when a Gemini key is configured, the optional AI note and the older history of companies whose filings we cannot find.",
    roleBg: "Вход (акаунт в Google) и, когато е настроен ключ за Gemini, незадължителната бележка от ИИ и по-старата история на компании, чиито отчети не намираме.",
    dataEn: "For sign-in: name, email, profile photo. For Gemini: the ticker, public figures, and the language of the note. Not your email.",
    dataBg: "При вход: име, поща, снимка. При Gemini: тикерът, публичните числа и езикът на бележката. Не и Вашата поща.",
    placeEn: "Google Ireland and Google LLC in the United States. Same transfer tools as above.",
    placeBg: "Google Ireland и Google LLC в Съединените щати. Същите инструменти за прехвърляне като по-горе.",
  },
  {
    name: "OpenAI",
    roleEn: "Optional fallback for the same AI note, only if an OpenAI key is configured. Gemini is used first when its key exists.",
    roleBg: "Незадължителен резервен доставчик за същата бележка от ИИ, само ако е настроен ключ за OpenAI. При наличен ключ за Gemini първо се ползва Gemini.",
    dataEn: "The same prompt as Gemini: ticker, public figures, and language. Not your email.",
    dataBg: "Същата заявка като към Gemini: тикер, публични числа и език. Не и Вашата поща.",
    placeEn: "United States. Standard Contractual Clauses.",
    placeBg: "Съединени щати. Стандартни договорни клаузи.",
  },
  {
    name: "Yahoo Finance",
    roleEn: "Market prices, fundamentals, news, dividends, and FX, fetched by our server.",
    roleBg: "Цени, фундаментали, новини, дивиденти и валутни курсове, теглени от нашия сървър.",
    dataEn: "The ticker or currency pair you asked to see. Your email is not attached.",
    dataBg: "Тикерът или валутната двойка, които сте поискали. Пощата Ви не се прилага.",
    placeEn: "United States. The request comes from our server.",
    placeBg: "Съединени щати. Заявката тръгва от нашия сървър.",
  },
  {
    name: "Financial Modeling Prep",
    roleEn: "Fundamentals on the server, and company logos in the browser from financialmodelingprep.com.",
    roleBg: "Фундаментали на сървъра и лога на дружества в браузъра от financialmodelingprep.com.",
    dataEn: "The ticker. A logo request also sends your IP address to that host.",
    dataBg: "Тикерът. Заявката за лого праща и IP адреса Ви към този хост.",
    placeEn: "United States.",
    placeBg: "Съединени щати.",
  },
  {
    name: "Alpha Vantage",
    roleEn: "Optional older financial statements, only when a key is configured.",
    roleBg: "Незадължителни по-стари отчети, само когато е настроен ключ.",
    dataEn: "The ticker, from our server.",
    dataBg: "Тикерът, от нашия сървър.",
    placeEn: "United States.",
    placeBg: "Съединени щати.",
  },
  {
    name: "Trading 212",
    roleEn: "Your broker, only if you paste an API key. vrozex calls read endpoints for positions, account summary, order history, and dividends. It does not send orders.",
    roleBg: "Вашият брокер, само ако поставите API ключ. vrozex вика четящи адреси за позиции, обобщение на сметката, история на поръчки и дивиденти. Не изпраща поръчки.",
    dataEn: "The key you created, and the portfolio data Trading 212 returns.",
    dataBg: "Ключът, който сте създали, и портфейлните данни, които Trading 212 връща.",
    placeEn: "United Kingdom. The UK has a European Commission adequacy decision.",
    placeBg: "Обединено кралство. За Обединеното кралство има решение за адекватност на Европейската комисия.",
  },
  {
    name: "YouTube and Vimeo",
    roleEn: "Only after you press to load a video inside an article. The player is not loaded on its own.",
    roleBg: "Само след като натиснете да се зареди видео в статия. Плейърът не се зарежда сам.",
    dataEn: "Your IP address, and cookies those sites may set once the player loads.",
    dataBg: "IP адресът Ви и бисквитки, които тези сайтове могат да сложат, след като плейърът се зареди.",
    placeEn: "YouTube is Google (see above). Vimeo is in the United States.",
    placeBg: "YouTube е Google (вижте по-горе). Vimeo е в Съединените щати.",
  },
];

/** localStorage keys removed in the browser when the account is deleted. */
export const ACCOUNT_DELETION_LOCAL_KEYS = [
  watchlistStorageKey(),
  WATCHLIST_SNAPSHOT_KEY,
  STOCK_RECENT_STORAGE_KEY,
  PORTFOLIO_HOLDINGS_TTL_CACHE_KEY,
  PORTFOLIO_DIVIDENDS_DAY_CACHE_KEY,
  EVENTS_TAB_TTL_CACHE_KEY,
  ANALYTICS_VISITOR_KEY,
  ANALYTICS_SESSION_KEY,
  VERCEL_ATTRIBUTION_KEY,
] as const;

export function storageByCategory(category: StorageCategory): StorageItem[] {
  return STORAGE_ITEMS.filter((item) => item.category === category);
}
