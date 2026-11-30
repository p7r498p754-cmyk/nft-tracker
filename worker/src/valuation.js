// Market estimate: median of recent, outlier-trimmed sales of the same gift type (port of valuation.py).
const TIERS = [["exact", 3, 14], ["model", 5, 14]];
const MAX_AGE = 72 * 3600e3;
const MAX_SPREAD = 0.6;
export const HISTORY_DAYS = 14;
const DAY = 86400e3;

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const percentile = (sorted, q) => sorted[Math.floor((sorted.length - 1) * q)];
const norm = (s) => String(s ?? "").trim().toLowerCase();

function key(e, tier) {
  const [n, m, b, s] = [e.name, e.model, e.backdrop, e.symbol].map(norm);
  if (!n || n === "unknown") return null;
  if (tier === "exact") return m && b && s ? [n, m, b, s].join("|") : null;
  return m ? [n, m].join("|") : null;
}

export function estimate(event, sales, now) {
  for (const [tier, minSales, days] of TIERS) {
    const k = key(event, tier);
    if (k === null) continue;
    const rows = sales.filter((s) => s.id !== event.id && key(s, tier) === k &&
                                     event.at - s.at >= 0 && event.at - s.at <= days * DAY);
    if (rows.length < minSales) continue;
    const med = median(rows.map((r) => r.price));
    const mad = median(rows.map((r) => Math.abs(r.price - med)));
    const limit = mad > 0 ? 3 * 1.4826 * mad : med * 0.25;
    const kept = rows.filter((r) => Math.abs(r.price - med) <= limit);
    if (kept.length < minSales) continue;
    const newest = Math.max(...kept.map((r) => r.at));
    if (now - newest > MAX_AGE) continue;
    const prices = kept.map((r) => r.price).sort((a, b) => a - b);
    const value = median(prices);
    if (value <= 0 || (percentile(prices, 0.75) - percentile(prices, 0.25)) / value > MAX_SPREAD) continue;
    return { value, tier, sales: kept.length, newest };
  }
  return null;
}

// Listing is at least `threshold` percent below the estimate (+margin for model-level estimates).
export function evaluate(event, sales, threshold, now, margin = 10) {
  if (!(event.type === "listing" || event.type === "price_update") || event.price <= 0) return null;
  const est = estimate(event, sales, now);
  if (!est) return null;
  const discount = ((est.value - event.price) / est.value) * 100;
  return discount >= threshold + (est.tier === "model" ? margin : 0) ? { est, discount } : null;
}
