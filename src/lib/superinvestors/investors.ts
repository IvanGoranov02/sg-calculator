/**
 * Followed investors. Their holdings come from the 13F reports their firms file with the SEC
 * every quarter (within 45 days of the quarter end). `ciks` lists every filer the same
 * portfolio has been reported under, oldest first; when two report the same quarter, the later
 * one in the list is used (a successor or parent that took over the report), never both.
 * Adding an investor is adding a line here: the collection picks it up on its next run.
 */
export type SuperInvestor = {
  slug: string;
  person: string;
  firm: string;
  ciks: string[];
};

export const SUPER_INVESTORS: SuperInvestor[] = [
  { slug: "warren-buffett", person: "Warren Buffett", firm: "Berkshire Hathaway", ciks: ["1067983"] },
  { slug: "bill-ackman", person: "Bill Ackman", firm: "Pershing Square", ciks: ["1336528", "2026053"] },
  { slug: "seth-klarman", person: "Seth Klarman", firm: "Baupost Group", ciks: ["1061768"] },
  { slug: "stanley-druckenmiller", person: "Stanley Druckenmiller", firm: "Duquesne Family Office", ciks: ["1536411"] },
  { slug: "david-tepper", person: "David Tepper", firm: "Appaloosa", ciks: ["1006438", "1656456"] },
  { slug: "li-lu", person: "Li Lu", firm: "Himalaya Capital", ciks: ["1709323"] },
  { slug: "bill-gates", person: "Bill Gates", firm: "Gates Foundation Trust", ciks: ["1166559"] },
  { slug: "carl-icahn", person: "Carl Icahn", firm: "Icahn Enterprises", ciks: ["921669"] },
  { slug: "terry-smith", person: "Terry Smith", firm: "Fundsmith", ciks: ["1569205"] },
  { slug: "michael-burry", person: "Michael Burry", firm: "Scion Asset Management", ciks: ["1649339"] },
];

export function superInvestorBySlug(slug: string): SuperInvestor | null {
  return SUPER_INVESTORS.find((i) => i.slug === slug) ?? null;
}
