// Price history for one coin (Mini App "Курсы" → tap a coin). Candles come from the first public exchange that answers
// (see marketdata.js) in USDT and are converted to rubles by the Mini App endpoint. Cached in kv so a popular coin costs one
// outside request per cache window, not one per viewer.
import { kvJson, kvSetJson } from "./db.js";
import { COIN_PERIODS, candleSources, TICKERS } from "./marketdata.js";

export { COIN_PERIODS };

// Dollar: official Bank of Russia dynamics (one record per working day), already in rubles.
const CBR_DAYS = { "1d": 7, "7d": 14, "1m": 31, "1y": 366, all: 9000 };
const dmy = (t) => { const d = new Date(t); return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`; };
async function cbrDollar(period, now) {
  const res = await fetch(`https://www.cbr.ru/scripts/XML_dynamic.asp?date_req1=${dmy(now - CBR_DAYS[period] * 86400e3)}&date_req2=${dmy(now)}&VAL_NM_RQ=R01235`, { headers: { "user-agent": "Mozilla/5.0 (compatible; nft-tracker)" } });
  if (!res.ok) throw new Error("ЦБ РФ HTTP " + res.status);
  const xml = await res.text();
  const pts = [];
  for (const m of xml.matchAll(/<Record Date="(\d\d)\.(\d\d)\.(\d{4})"[^>]*>\s*<Nominal>(\d+)<\/Nominal>\s*<Value>([\d,]+)<\/Value>/g)) {
    const v = Number(m[5].replace(",", ".")) / Number(m[4]);
    if (v > 0) pts.push([Date.UTC(+m[3], +m[2] - 1, +m[1]), v]);
  }
  if (pts.length < 2) throw new Error("ЦБ РФ: нет данных");
  const step = Math.ceil(pts.length / 600);                          // long ranges: keep the chart light
  return step > 1 ? pts.filter((_, i) => i % step === 0 || i === pts.length - 1) : pts;
}

export async function coinChart(env, sym, period, now = Date.now()) {
  const cfg = COIN_PERIODS[period];
  if (!cfg || !/^[A-Z0-9]{2,10}$/.test(sym)) return { error: "bad request", status: 400 };
  const pair = sym === "GRAM" || sym === "STARS" ? "TON" : sym;      // GRAM is the former Toncoin; Stars are priced off the same market (scaled by the endpoint)
  const key = `cc:${pair}:${period}`;
  const hit = await kvJson(env, key, null);
  if (hit?.pts?.length && now - hit.at < cfg.ttl * 1000) return { pts: hit.pts, cached: true };
  if (sym === "USD") {
    try { const pts = await cbrDollar(period, now); await kvSetJson(env, key, { at: now, pts }); return { pts, rub: true }; }
    catch (e) { return hit?.pts?.length ? { pts: hit.pts, rub: true, stale: true } : { error: String(e?.message ?? e).slice(0, 80), status: 404 }; }
  }
  const why = [];
  for (const source of candleSources) {
    try {
      let pts = [];
      for (const t of TICKERS[sym] ?? [sym]) {                          // the same coin may be listed under its old or new ticker
        try { pts = await source(t, cfg, now); } catch (e) { if (t === (TICKERS[sym] ?? [sym]).at(-1)) throw e; continue; }
        if (pts.length > 1) break;
      }
      if (pts.length > 1) {
        await kvSetJson(env, key, { at: now, pts }); return { pts };
      }
      why.push("нет данных");
    } catch (e) { why.push(String(e?.message ?? e).slice(0, 60)); }
  }
  if (hit?.pts?.length) return { pts: hit.pts, stale: true };         // better an old chart than none
  return { error: why.join("; ") || "нет графика", status: 404 };
}
