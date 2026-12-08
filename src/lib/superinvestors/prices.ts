import { yahooFinance } from "@/lib/yahooFinanceClient";

const cache = new Map<string, { at: number; price: number | null }>();
const TTL_MS = 5 * 60_000;

/** Latest US-dollar prices for tickers (one batched request; a few minutes' cache). */
export async function livePrices(tickers: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const now = Date.now();
  const todo: string[] = [];
  for (const t of new Set(tickers)) {
    const hit = cache.get(t);
    if (hit && now - hit.at < TTL_MS) {
      if (hit.price != null) out[t] = hit.price;
    } else todo.push(t);
  }
  for (let i = 0; i < todo.length; i += 60) {
    const batch = todo.slice(i, i + 60);
    try {
      const quotes = (await Promise.race([
        yahooFinance.quote(batch),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 6_000)),
      ])) as { symbol?: string; regularMarketPrice?: number; currency?: string }[];
      const got = new Map((Array.isArray(quotes) ? quotes : [quotes]).map((q) => [q.symbol ?? "", q]));
      for (const t of batch) {
        const q = got.get(t);
        const p = Number(q?.regularMarketPrice);
        const price = q && (q.currency ?? "USD").toUpperCase() === "USD" && Number.isFinite(p) && p > 0 ? p : null;
        cache.set(t, { at: now, price });
        if (price != null) out[t] = price;
      }
    } catch {
      /* prices are an extra; the page shows without them */
    }
  }
  return out;
}
