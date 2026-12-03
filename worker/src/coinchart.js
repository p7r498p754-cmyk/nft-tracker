// Price history for one coin (Mini App "Курсы" → tap a coin). Binance public klines in USDT, converted to rubles with the current
// Bank of Russia dollar rate. Cached in kv so a popular coin costs one outside request per cache window, not one per viewer.
import { kvJson, kvSetJson } from "./db.js";

export const COIN_PERIODS = {             // interval and candle count per period; ttl in seconds
  "1d": { interval: "15m", limit: 96, ttl: 120 },
  "7d": { interval: "1h", limit: 168, ttl: 600 },
  "1m": { interval: "4h", limit: 180, ttl: 1800 },
  "1y": { interval: "1d", limit: 365, ttl: 3600 },
  all: { interval: "1w", limit: 1000, ttl: 6 * 3600 },
};
const HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

export async function coinChart(env, sym, period, now = Date.now()) {
  const cfg = COIN_PERIODS[period];
  if (!cfg || !/^[A-Z0-9]{2,10}$/.test(sym)) return { error: "bad request", status: 400 };
  const key = `cc:${sym}:${period}`;
  const hit = await kvJson(env, key, null);
  if (hit?.pts?.length && now - hit.at < cfg.ttl * 1000) return { pts: hit.pts, cached: true };
  let lastErr = "";
  for (const host of HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/klines?symbol=${sym}USDT&interval=${cfg.interval}&limit=${cfg.limit}`, { headers: { accept: "application/json" } });
      if (!res.ok) { lastErr = `Binance HTTP ${res.status}`; if (res.status === 400) break; continue; }
      const data = await res.json();
      if (!Array.isArray(data)) { lastErr = "Binance: ответ не список"; continue; }
      const pts = data.map((c) => [Number(c[0]), Number(c[4])]).filter((p) => p[0] > 0 && p[1] > 0);
      if (!pts.length) { lastErr = "нет данных"; continue; }
      await kvSetJson(env, key, { at: now, pts });
      return { pts };
    } catch (e) { lastErr = String(e?.message ?? e).slice(0, 80); }
  }
  if (hit?.pts?.length) return { pts: hit.pts, stale: true };         // better an old chart than none
  return { error: lastErr || "нет графика", status: 404 };
}
