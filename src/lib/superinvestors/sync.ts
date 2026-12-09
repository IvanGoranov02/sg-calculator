import { SUPER_INVESTORS, type SuperInvestor } from "@/lib/superinvestors/investors";
import { buildPortfolio } from "@/lib/superinvestors/portfolio";
import { FIGI_BATCH, fetchFiling, listFilings, mapCusips, PARSER_VERSION, type FilingRef } from "@/lib/superinvestors/sec13f";
import {
  cusipsToMap,
  knownFilings,
  readFilings,
  readLatestAll,
  removeUnfollowed,
  saveFiling,
  saveState,
  saveTickers,
  writePortfolio,
} from "@/lib/superinvestors/store";

export type SyncResult = {
  read: number;
  failed: number;
  /** Filings still to read after this run. */
  remaining: number;
  tickers: number;
  rebuilt: string[];
  errors: string[];
};

/** Time kept back at the end of a run for rebuilding quarters and looking up tickers. */
const RESERVE_MS = 12_000;

/**
 * One collection run: finds new 13F filings of every followed investor, reads the newest ones
 * first (then older history), rebuilds the quarters of investors with anything new, and looks up
 * tickers for securities without one. Safe to run as often as wanted; each run continues where
 * the previous stopped.
 */
export async function runSuperInvestorSync(budgetMs = 50_000): Promise<SyncResult> {
  const started = Date.now();
  const left = () => budgetMs - (Date.now() - started);
  const errors: string[] = [];
  const known = await knownFilings();

  const work: { inv: SuperInvestor; ref: FilingRef }[] = [];
  const failedBy = new Map<string, number>();
  for (const inv of SUPER_INVESTORS) {
    let failed = 0;
    for (const cik of inv.ciks) {
      try {
        for (const ref of await listFilings(cik)) {
          const mark = known.get(ref.accession);
          if (mark?.status === "failed") failed++;
          if (!mark || (mark.status === "failed" && mark.parser < PARSER_VERSION)) work.push({ inv, ref });
        }
      } catch (e) {
        errors.push(`${inv.slug}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    failedBy.set(inv.slug, failed);
  }
  // Newest quarters first, so a fresh report is shown before older history is filled in.
  work.sort((a, b) => b.ref.period.localeCompare(a.ref.period) || b.ref.filedAt.localeCompare(a.ref.filedAt));

  const touched = new Set<string>();
  let read = 0;
  let failed = 0;
  const done = new Set<string>();
  for (const w of work) {
    if (left() < RESERVE_MS) break;
    const parsed = await fetchFiling(w.ref).catch((e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : String(e) }));
    // A network failure is not stored: the filing is simply tried again next run.
    if (!parsed.ok && /no answer|: 5\d\d|: 429|timeout|aborted|fetch failed/i.test(parsed.reason)) {
      errors.push(`${w.ref.accession}: ${parsed.reason}`);
      continue;
    }
    await saveFiling({
      accession: w.ref.accession,
      cik: w.ref.cik,
      form: w.ref.form,
      period: w.ref.period,
      filedAt: w.ref.filedAt,
      status: parsed.ok ? "ok" : "failed",
      amendment: parsed.ok ? parsed.amendment : null,
      parser: PARSER_VERSION,
      note: parsed.ok ? parsed.note : parsed.reason,
      positions: parsed.ok ? parsed.positions : [],
    });
    done.add(w.ref.accession);
    if (parsed.ok) read++;
    else {
      failed++;
      failedBy.set(w.inv.slug, (failedBy.get(w.inv.slug) ?? 0) + 1);
    }
    touched.add(w.inv.slug);
  }

  // Investors taken off the list leave no quarters behind.
  await removeUnfollowed(SUPER_INVESTORS.map((i) => i.slug)).catch((e: unknown) =>
    errors.push(`cleanup: ${e instanceof Error ? e.message : String(e)}`),
  );

  // Investors with stored filings but no quarters yet (a build that was cut short) are rebuilt too.
  const built = new Set((await readLatestAll().catch(() => [])).map((r) => r.slug));
  const rebuilt: string[] = [];
  for (const inv of SUPER_INVESTORS) {
    if (!touched.has(inv.slug) && built.has(inv.slug)) continue;
    try {
      const filings = await readFilings(inv.ciks);
      if (!filings.length) continue;
      await writePortfolio(inv.slug, buildPortfolio(inv.ciks, filings));
      rebuilt.push(inv.slug);
    } catch (e) {
      errors.push(`${inv.slug} rebuild: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Tickers: OpenFIGI allows 25 requests a minute without a key; a few per run.
  let tickers = 0;
  try {
    const todo = await cusipsToMap(FIGI_BATCH * 8);
    for (let i = 0; i < todo.length && left() > 3_000; i += FIGI_BATCH) {
      const map = await mapCusips(todo.slice(i, i + FIGI_BATCH));
      await saveTickers(map);
      tickers += map.size;
      await new Promise((r) => setTimeout(r, FIGI_BATCH > 10 ? 300 : 2_500));
    }
  } catch (e) {
    errors.push(`tickers: ${e instanceof Error ? e.message : String(e)}`);
  }

  const remainingBy = new Map<string, number>();
  for (const w of work) if (!done.has(w.ref.accession)) remainingBy.set(w.inv.slug, (remainingBy.get(w.inv.slug) ?? 0) + 1);
  for (const inv of SUPER_INVESTORS) {
    await saveState(inv.slug, remainingBy.get(inv.slug) ?? 0, failedBy.get(inv.slug) ?? 0, null).catch(() => 0);
  }
  const remaining = [...remainingBy.values()].reduce((a, n) => a + n, 0);
  return { read, failed, remaining, tickers, rebuilt, errors: errors.slice(0, 20) };
}
