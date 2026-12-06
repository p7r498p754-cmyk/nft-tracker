// Price history for the Mini App. Floors every scan refresh, sales aggregated hourly into one row per collection per day.
import { since as salesSince } from "./salesparts.js";
import { kvGet, kvSet, kvJson, kvSetJson } from "./db.js";
import { shortName } from "./card.js";

const DAY = 86400e3;
export const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export async function recordFloors(env, map, now) {
  const day = dayOf(now);
  // Only floors that moved by 1% or more since the last write today: most collections do not change every 15 minutes, and every
  // upsert costs a database write (the free plan allows 100 000 a day).
  const last = await kvJson(env, "floors_rec", null);
  const prev = last?.day === day ? last.map ?? {} : {};
  const rows = Object.entries(map).filter(([k, v]) => v > 0 && !(prev[k] > 0 && Math.abs(v / prev[k] - 1) < 0.01));   // a move under 1% is not worth a write
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += 50) {
    await env.DB.batch(rows.slice(i, i + 50).map(([k, v]) => env.DB.prepare(
      `INSERT INTO daily(day,k,floor_lo,floor_last) VALUES (?,?,?,?)
       ON CONFLICT(day,k) DO UPDATE SET floor_lo=min(coalesce(floor_lo,excluded.floor_lo),excluded.floor_lo), floor_last=excluded.floor_last`)
      .bind(day, k, v, v)));
  }
  await kvSetJson(env, "floors_rec", { day, map: { ...prev, ...Object.fromEntries(rows) } });
}

// Once an hour: today's sales per collection (count, median, lowest, highest).
export async function recordSales(env, now) {
  if (now - Number(await kvGet(env, "hist_at", "0")) < 3600e3) return;
  await kvSet(env, "hist_at", now);
  const first = (await kvGet(env, "hist_backfill", "")) !== "1";      // once: turn the sales already stored (≈14 days) into daily rows
  const since = first ? 0 : Date.parse(dayOf(now) + "T00:00:00Z");
  const from = first ? "sales" : await salesSince(env, since);                // today's day-tables only (no index by time)
  const rows = (await env.DB.prepare(`SELECT name, price, at FROM ${from} WHERE price>0 AND at>=?`).bind(since).all()).results;
  const by = new Map();
  for (const r of rows) { const key = dayOf(r.at) + "|" + r.name; if (!by.has(key)) by.set(key, []); by.get(key).push(r.price); }
  if (first) await kvSet(env, "hist_backfill", "1");
  const list = [...by].map(([key, p]) => [key.slice(0, 10), key.slice(11), p]);
  for (let i = 0; i < list.length; i += 50) {
    await env.DB.batch(list.slice(i, i + 50).map(([day, name, p]) => env.DB.prepare(
      `INSERT INTO daily(day,k,name,sales_n,med,sales_lo,sales_hi) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(day,k) DO UPDATE SET name=excluded.name, sales_n=excluded.sales_n, med=excluded.med, sales_lo=excluded.sales_lo, sales_hi=excluded.sales_hi`)
      .bind(day, shortName(name), name, p.length, median(p), Math.min(...p), Math.max(...p))));
  }
}

export const PERIODS = { "24h": 1, "7d": 7, "14d": 14, "30d": 30, "90d": 90, "1y": 365, all: 36500 };

// Points {t, med, lo, n}: hourly buckets for 24h, daily otherwise. Short periods come from the raw sales, long ones from `daily`.
// Open, high, low, close of a bucket of sales listed oldest first.
const candle = (p) => ({ o: p[0], c: p[p.length - 1], h: Math.max(...p), l: Math.min(...p) });

export async function series(env, key, period, now) {
  const days = PERIODS[period];
  if (!days) return { points: [], note: "period" };
  const latest = await env.DB.prepare("SELECT name FROM daily WHERE k=? AND name<>'' ORDER BY day DESC LIMIT 1").bind(key).first();
  const name = latest?.name ?? null;
  const since = now - days * DAY;
  if (days <= 14 && name) {
    const rows = (await env.DB.prepare("SELECT price, at FROM sales WHERE name=? AND at>? ORDER BY at LIMIT 5000").bind(name, since).all()).results;
    const step = days === 1 ? 3600e3 : DAY;
    const by = new Map();
    for (const r of rows) { const b = Math.floor(r.at / step) * step; if (!by.has(b)) by.set(b, []); by.get(b).push(r.price); }
    const points = [...by].map(([t, p]) => ({ t, med: median(p), lo: Math.min(...p), n: p.length, ...candle(p) }));
    const fl = (await env.DB.prepare("SELECT day, floor_lo FROM daily WHERE k=? AND day>=? AND floor_lo>0 ORDER BY day").bind(key, dayOf(since)).all()).results;
    return { name, points, floors: days === 1 ? [] : fl.map((r) => ({ t: Date.parse(r.day + "T12:00:00Z"), v: r.floor_lo })), since };
  }
  const rows = (await env.DB.prepare("SELECT day, med, floor_lo, sales_lo, sales_hi, sales_n FROM daily WHERE k=? AND day>=? ORDER BY day")
    .bind(key, dayOf(since)).all()).results;
  // Only daily summaries are kept for long ranges: the candle body runs from the previous day's median to this day's median,
  // the wicks are the day's lowest and highest sale.
  let prev = null;
  const points = rows.map((r) => { const o = prev ?? r.med; if (r.med != null) prev = r.med;
    return { t: Date.parse(r.day + "T12:00:00Z"), med: r.med, lo: r.sales_lo, n: r.sales_n, o, c: r.med, h: Math.max(r.sales_hi ?? r.med, o ?? 0, r.med ?? 0), l: Math.min(r.sales_lo ?? r.med, o ?? Infinity, r.med ?? Infinity) }; }).filter((p) => p.med != null);
  const floors = rows.filter((r) => r.floor_lo > 0).map((r) => ({ t: Date.parse(r.day + "T12:00:00Z"), v: r.floor_lo }));
  return { name, points, floors, since };
}

// Sales of one collection narrowed by model / backdrop / symbol. Raw sales are kept ~14 days, so this is limited to that.
export async function seriesFiltered(env, name, period, now, f = {}) {
  const days = Math.min(PERIODS[period] ?? 7, 14);
  const since = now - days * DAY;
  const where = ["name=?", "at>?"], args = [name, since];
  for (const [col, v] of [["model", f.model], ["backdrop", f.backdrop], ["symbol", f.symbol]]) if (v) { where.push(`${col}=?`); args.push(v); }
  const rows = (await env.DB.prepare(`SELECT price, at, model, backdrop, symbol FROM sales WHERE ${where.join(" AND ")} ORDER BY at LIMIT 5000`).bind(...args).all()).results;
  const step = days === 1 ? 3600e3 : DAY;
  const by = new Map();
  for (const r of rows) { const b = Math.floor(r.at / step) * step; if (!by.has(b)) by.set(b, []); by.get(b).push(r.price); }
  const points = [...by].map(([t, p]) => ({ t, med: median(p), lo: Math.min(...p), n: p.length, ...candle(p) }));
  const recent = rows.slice(-10).reverse().map((r) => ({ price: r.price, at: r.at, model: r.model, backdrop: r.backdrop, symbol: r.symbol }));
  return { name, points, floors: [], recent, filtered: true, days, total: rows.length, since };
}
