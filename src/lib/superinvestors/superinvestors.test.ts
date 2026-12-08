import assert from "node:assert/strict";
import { test } from "node:test";

import { buildPortfolio, diffHoldings, splitFactor, tradedShares, type StoredFiling } from "./portfolio";
import { checkTextTotals, parseInfoTableText, parseInfoTableXml, toPositions, validCusip } from "./sec13f";

test("CUSIP check digits", () => {
  assert.equal(validCusip("037833100"), true); // Apple
  assert.equal(validCusip("025816109"), true); // American Express
  assert.equal(validCusip("037833101"), false);
  assert.equal(validCusip("COMMON123"), false);
});

test("an XML table is added up per security and its unit follows the filing date", () => {
  const row = (v: number, s: number) =>
    `<infoTable><nameOfIssuer>APPLE INC</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>037833100</cusip><value>${v}</value><shrsOrPrnAmt><sshPrnamt>${s}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable>`;
  const xml = `<informationTable xmlns="x">${row(2000, 10)}${row(3000, 15)}${row(1000, 5)}</informationTable>`;
  const rows = parseInfoTableXml(xml);
  assert.equal(rows.length, 3);
  // Filed in 2024: dollars.
  const now = toPositions(rows, "2024-02-14").positions;
  assert.deepEqual(now.map((p) => [p.c, p.s, p.v]), [["037833100", 30, 6000]]);
  // Filed in 2020: thousands, unless the prices show otherwise (here $200k a share would be absurd).
  assert.equal(toPositions(rows, "2020-02-14").positions[0]!.v, 6000);
  const thousands = parseInfoTableXml(xml.replace(/<value>(\d+)<\/value>/g, (_, v: string) => `<value>${Number(v) / 1000}</value>`));
  assert.equal(toPositions(thousands, "2020-02-14").positions[0]!.v, 6000);
});

test("an old text table: names over two lines, lots on their own lines, checked against the stated total", () => {
  const doc = `
Form 13F Information Table Value Total: $ 1,600
Form 13F Information Table Entry Total: 3
American
  Express Co.       Com     025816 10 9       1,000        20,000             X     4, 5     20,000
                                                500        10,000             X     4, 10    10,000
Apple Inc           Com     037833100           100         1,000             X     4         1,000
`;
  const t = parseInfoTableText(doc);
  assert.equal(t.rows.length, 3);
  assert.equal(t.rows[1]!.c, "025816109");
  assert.equal(t.rows[0]!.n, "American Express Co.");
  assert.equal(checkTextTotals(t.rows, t.total), null);
  assert.match(checkTextTotals(t.rows.slice(0, 2), t.total) ?? "", /add up/);
});

const pos = (c: string, s: number, v: number) => ({ c, n: c, k: "COM", s, v, t: "SH" as const, p: null });
const filing = (accession: string, period: string, filedAt: string, positions: ReturnType<typeof pos>[], form: StoredFiling["form"] = "13F-HR", amendment: StoredFiling["amendment"] = null, cik = "1"): StoredFiling => ({
  accession,
  cik,
  form,
  period,
  filedAt,
  amendment,
  positions,
});

test("a confidential stake revealed by a later amendment is added to its quarter; a restatement replaces it", () => {
  const q = buildPortfolio(
    ["1"],
    [
      filing("a", "2020-09-30", "2020-11-16", [pos("A", 100, 1000)]),
      filing("b", "2020-09-30", "2021-02-16", [pos("B", 50, 500)], "13F-HR/A", "NEW HOLDINGS"),
      filing("c", "2020-12-31", "2021-02-16", [pos("A", 100, 1000)]),
      filing("d", "2020-12-31", "2021-03-01", [pos("A", 80, 800)], "13F-HR/A", "RESTATEMENT"),
    ],
  );
  assert.deepEqual(
    q.map((p) => [p.period, p.holdings.map((h) => `${h.c}:${h.s}`).join(",")]),
    [
      ["2020-09-30", "A:100,B:50"],
      ["2020-12-31", "A:80"],
    ],
  );
  assert.equal(q[0]!.amendedAt, "2021-02-16");
  assert.deepEqual(
    q[1]!.changes.map((c) => [c.c, c.kind]),
    [
      ["B", "sold"],
      ["A", "reduce"],
    ],
  );
});

test("when a successor files the same quarter, only its report is used", () => {
  const q = buildPortfolio(["1", "2"], [filing("a", "2025-06-30", "2025-08-14", [pos("A", 100, 1000)], "13F-HR", null, "1"), filing("b", "2025-06-30", "2025-08-14", [pos("A", 100, 1000)], "13F-HR", null, "2")]);
  assert.equal(q.length, 1);
  assert.equal(q[0]!.cik, "2");
  assert.equal(q[0]!.holdings[0]!.s, 100);
});

test("a split is not a purchase: Apple 4:1 in 2020 with some shares sold", () => {
  // Berkshire: 245.16M shares at $364.80 (Q2 2020), 944.30M at $115.81 (Q3 2020).
  const ch = diffHoldings([pos("037833100", 944_295_554, 109_359_000_000)], [pos("037833100", 245_155_566, 89_432_000_000)]);
  assert.equal(ch[0]!.split, 4);
  assert.equal(ch[0]!.kind, "reduce");
  assert.equal(tradedShares(ch[0]!), 944_295_554 - 245_155_566 * 4);
  // A real doubling of a position at a flat price is a purchase.
  assert.equal(splitFactor(200, 100, 2000, 1000), null);
  assert.equal(diffHoldings([pos("X", 200, 2000)], [pos("X", 100, 1000)])[0]!.kind, "add");
});
