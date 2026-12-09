/**
 * Followed investors. Their holdings come from the 13F reports their firms file with the SEC
 * every quarter (within 45 days of the quarter end). `ciks` lists every filer the same
 * portfolio has been reported under, oldest first; when two report the same quarter, the later
 * one in the list is used (a successor or parent that took over the report), never both.
 * Adding an investor is adding a line here: the collection picks it up on its next run.
 */
export type InvestorPhoto = {
  /** Square face crop in /public. */
  src: string;
  author: string;
  license: string;
  /** The original on Wikimedia Commons. */
  source: string;
};

export type SuperInvestor = {
  slug: string;
  person: string;
  firm: string;
  ciks: string[];
  /** How the investor is known to invest. */
  style: { en: string; bg: string };
  /** Free-licence portrait; investors without one get their initials. */
  photo?: InvestorPhoto;
};

const commons = (file: string) =>
  `https://commons.wikimedia.org/wiki/File:${file}`;

export const SUPER_INVESTORS: SuperInvestor[] = [
  {
    slug: "warren-buffett",
    person: "Warren Buffett",
    firm: "Berkshire Hathaway",
    ciks: ["1067983"],
    style: {
      en: "Value · long-term compounding",
      bg: "Стойност · дългосрочно",
    },
    photo: {
      src: "/superinvestors/warren-buffett.jpg",
      author: "USA International Trade Administration",
      license: "Public domain",
      source: commons(
        "Warren_Buffett_at_the_2015_SelectUSA_Investment_Summit_(cropped).jpg",
      ),
    },
  },
  {
    slug: "bill-ackman",
    person: "Bill Ackman",
    firm: "Pershing Square",
    ciks: ["1336528", "2026053"],
    style: { en: "Activist · concentrated", bg: "Активист · концентриран" },
    photo: {
      src: "/superinvestors/bill-ackman.jpg",
      author: "Senate Democrats",
      license: "CC BY 2.0",
      source: commons("Valeant_Pharmaceuticals'_Business_Model_(headshot).jpg"),
    },
  },
  {
    slug: "seth-klarman",
    person: "Seth Klarman",
    firm: "Baupost Group",
    ciks: ["1061768"],
    style: {
      en: "Deep value · margin of safety",
      bg: "Дълбока стойност · марж на сигурност",
    },
    photo: {
      src: "/superinvestors/seth-klarman.jpg",
      author: "Maryland GovPics",
      license: "CC BY 2.0",
      source: commons("Seth_Klarman_at_147th_Preakness_Stakes.jpg"),
    },
  },
  {
    slug: "stanley-druckenmiller",
    person: "Stanley Druckenmiller",
    firm: "Duquesne Family Office",
    ciks: ["1536411"],
    style: { en: "Global macro · growth", bg: "Глобална макро · растеж" },
  },
  {
    slug: "david-tepper",
    person: "David Tepper",
    firm: "Appaloosa",
    ciks: ["1006438", "1656456"],
    style: {
      en: "Distressed · opportunistic",
      bg: "Проблемни активи · опортюнистичен",
    },
    photo: {
      src: "/superinvestors/david-tepper.jpg",
      author: "Appaloosa Management",
      license: "CC BY-SA 3.0",
      source: commons("David_Tepper_01.jpg"),
    },
  },
  {
    slug: "li-lu",
    person: "Li Lu",
    firm: "Himalaya Capital",
    ciks: ["1709323"],
    style: { en: "Value · US and China", bg: "Стойност · САЩ и Китай" },
  },
  {
    slug: "bill-gates",
    person: "Bill Gates",
    firm: "Gates Foundation Trust",
    ciks: ["1166559"],
    style: { en: "Foundation endowment", bg: "Фондация · дарителски фонд" },
    photo: {
      src: "/superinvestors/bill-gates.jpg",
      author: "Bogdan Hoyaux / European Union",
      license: "CC BY 4.0",
      source: commons(
        "Bill_Gates_at_the_European_Commission_-_P067383-987995_(cropped)_5.jpg",
      ),
    },
  },
  {
    slug: "carl-icahn",
    person: "Carl Icahn",
    firm: "Icahn Enterprises",
    ciks: ["921669"],
    style: {
      en: "Activist · control stakes",
      bg: "Активист · контролни дялове",
    },
    photo: {
      src: "/superinvestors/carl-icahn.jpg",
      author: "AviateHistory",
      license: "CC0",
      source: commons("Carl_Icahn,_1980s.jpg"),
    },
  },
  {
    slug: "terry-smith",
    person: "Terry Smith",
    firm: "Fundsmith",
    ciks: ["1569205"],
    style: {
      en: "Quality growth · buy and hold",
      bg: "Качествен растеж · купи и дръж",
    },
    photo: {
      src: "/superinvestors/terry-smith.jpg",
      author: "New Zealand Government, Office of the Governor-General",
      license: "CC BY 4.0",
      source: commons("Terry_Smith_MNZM_investiture.jpg"),
    },
  },
  {
    slug: "dev-kantesaria",
    person: "Dev Kantesaria",
    firm: "Valley Forge Capital Management",
    ciks: ["1697868"],
    style: {
      en: "Quality compounders · concentrated",
      bg: "Качествени компании · концентриран",
    },
  },
];

/** Slugs of the followed investors; quarters stored for anyone else are removed on the next collection run. */
export const FOLLOWED_SLUGS = new Set(SUPER_INVESTORS.map((i) => i.slug));

export function superInvestorBySlug(slug: string): SuperInvestor | null {
  return SUPER_INVESTORS.find((i) => i.slug === slug) ?? null;
}
