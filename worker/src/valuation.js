// Market estimate: median of recent, outlier-trimmed sales of the same gift type (port of valuation.py).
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

function attributes(event) {
  const values = [event.name, event.model, event.backdrop, event.symbol].map(norm);
  return values.every(value => value && value !== "unknown") ? JSON.stringify(values) : null;
}

export function estimate(event, sales, now) {
    const k = attributes(event);
    if (!k) return null;
    const minSales = 3;
    const byGift = new Map();
    for (const sale of sales) {
      if (!sale.id || sale.id === event.id || attributes(sale) !== k || !(sale.price > 0) ||
          !Number.isFinite(sale.price) || sale.at > event.at || sale.at > now ||
          sale.at < now - HISTORY_DAYS * DAY) continue;
      if (!byGift.has(sale.id) || sale.at > byGift.get(sale.id).at) byGift.set(sale.id, sale);
    }
    const rows = [...byGift.values()];
    if (rows.length < minSales) return null;
    const med = median(rows.map((r) => r.price));
    const mad = median(rows.map((r) => Math.abs(r.price - med)));
    const limit = mad > 0 ? 3 * 1.4826 * mad : med * 0.25;
    const kept = rows.filter((r) => Math.abs(r.price - med) <= limit);
    if (kept.length < minSales) return null;
    const newest = Math.max(...kept.map((r) => r.at));
    if (now - newest > MAX_AGE) return null;
    const prices = kept.map((r) => r.price).sort((a, b) => a - b);
    const value = median(prices);
    if (value <= 0 || (percentile(prices, 0.75) - percentile(prices, 0.25)) / value > MAX_SPREAD) return null;
    return { value, tier: "exact", sales: kept.length, newest };
}

// Listing is at least `threshold` percent below the estimate (+margin for model-level estimates).
export function evaluate(event, sales, threshold, now, margin = 10) {
  if (!(event.type === "listing" || event.type === "price_update") || event.price <= 0) return null;
  const est = estimate(event, sales, now);
  if (!est) return null;
  const discount = ((est.value - event.price) / est.value) * 100;
  return discount >= threshold + (est.tier === "model" ? margin : 0) ? { est, discount } : null;
}
