/**
 * A quarter in which an investor bought or sold a stock, to shade on its price chart. 13F reports
 * give the holding at each quarter's end, not the day of the trade, so the whole quarter is marked.
 */
export type TradeMarker = {
  /** First and last day of the quarter (ISO dates). */
  start: string;
  end: string;
  kind: "buy" | "sell";
  /** Short line, e.g. "Q3 2020 · Reduced −3.7%". */
  label: string;
};

/** First day of the quarter that ends on `end` ("2020-09-30" → "2020-07-01"). */
export function quarterStart(end: string): string {
  const y = Number(end.slice(0, 4));
  const m = Number(end.slice(5, 7));
  const startMonth = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${String(startMonth).padStart(2, "0")}-01`;
}
