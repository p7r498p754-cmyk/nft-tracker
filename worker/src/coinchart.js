// Price history for one coin (Mini App "Курсы" → tap a coin). Candles come from the first public exchange that answers
// (see marketdata.js) in USDT and are converted to rubles by the Mini App endpoint. Cached in kv so a popular coin costs one
// outside request per cache window, not one per viewer.
import { kvJson, kvSetJson } from "./db.js";
import { COIN_PERIODS, candleSources } from "./marketdata.js";

export { COIN_PERIODS };

export async function coinChart(env, sym, period, now = Date.now()) {
  const cfg = COIN_PERIODS[period];
  if (!cfg || !/^[A-Z0-9]{2,10}$/.test(sym)) return { error: "bad request", status: 400 };
  const key = `cc:${sym}:${period}`;
  const hit = await kvJson(env, key, null);
  if (hit?.pts?.length && now - hit.at < cfg.ttl * 1000) return { pts: hit.pts, cached: true };
  const why = [];
  for (const source of candleSources) {
    try {
      const pts = await source(sym, cfg, now);
      if (pts.length > 1) { await kvSetJson(env, key, { at: now, pts }); return { pts }; }
      why.push("нет данных");
    } catch (e) { why.push(String(e?.message ?? e).slice(0, 60)); }
  }
  if (hit?.pts?.length) return { pts: hit.pts, stale: true };         // better an old chart than none
  return { error: why.join("; ") || "нет графика", status: 404 };
}
