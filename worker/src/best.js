// "🏆 Лучшее" (PREMIUM): gifts that are likely to grow, so that they can be bought now and sold at a profit.
// Signals: the trend of median sale prices, the lowest listing against recent sales, liquidity and the holiday calendar.
// This is a heuristic ranking, not a promise: the page says so.
import { kvJson, kvSetJson } from "./db.js";
import { shortName } from "./card.js";

const D = 86400e3;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Moving holidays by year (month-day of the peak).
const EASTER = { 2026: "04-12", 2027: "05-02", 2028: "04-16", 2029: "04-01", 2030: "04-21" };
const LUNAR = { 2026: "02-17", 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03" };

// peak: "MM-DD" or a table by year; lead: how many days before the peak demand starts to grow; gifts: collection names.
export const SEASONS = [
  { id: "ny", name: "Новый год", peak: "01-01", lead: 45, gifts: ["Pet Snake", "Candy Cane", "Xmas Stocking", "Holiday Drink", "Jingle Bells", "Ginger Cookie", "Winter Wreath", "Santa Hat", "Snow Globe", "Snow Mittens", "Sleigh Bell", "Spiced Wine", "Party Sparkler", "Jolly Chimp", "Cookie Heart"] },
  { id: "lunar", name: "Китайский Новый год", peak: LUNAR, lead: 30, gifts: ["Lunar Snake", "Big Year", "Snake Box", "Pet Snake", "Hoarse Horse"] },
  { id: "valentine", name: "День святого Валентина", peak: "02-14", lead: 30, gifts: ["Valentine Box", "Love Potion", "Cupid Charm", "Heart Locket", "Cookie Heart", "Love Candle", "Lucky Locket", "Bonded Ring", "Diamond Ring", "Eternal Rose", "Lush Bouquet", "Pretty Posy", "Toy Bear", "Trapped Heart", "Kissed Frog"] },
  { id: "march8", name: "8 Марта", peak: "03-08", lead: 20, gifts: ["Lush Bouquet", "Pretty Posy", "Perfume Bottle", "Eternal Rose", "Sakura Flower", "Spring Basket", "Precious Peach"] },
  { id: "easter", name: "Пасха", peak: EASTER, lead: 21, gifts: ["Easter Egg", "Spring Basket", "Bunny Muffin", "Jelly Bunny", "Sakura Flower"] },
  { id: "durov", name: "День рождения Дурова", peak: "10-10", lead: 14, gifts: ["Durov's Cap", "Durov's Glasses"] },
  { id: "halloween", name: "Хэллоуин", peak: "10-31", lead: 35, gifts: ["Witch Hat", "Mad Pumpkin", "Scared Cat", "Voodoo Doll", "Skull Flower", "Electric Skull", "Hex Pot", "Evil Eye", "Flying Broom", "Crystal Ball", "Jack-in-the-Box", "Spy Agaric", "Eternal Candle", "Magic Potion"] },
];

const peakTime = (s, year) => { const md = typeof s.peak === "string" ? s.peak : s.peak[year]; return md ? Date.parse(`${year}-${md}T00:00:00Z`) : null; };

// Season effect for one collection at `now`: s in [-1, 1] (+ growth is expected, − the holiday has passed / peaked), with the reason.
export function seasonOf(name, now) {
  const k = shortName(name);
  let best = null;
  for (const s of SEASONS) {
    if (!s.gifts.some((g) => shortName(g) === k)) continue;
    const y = new Date(now).getUTCFullYear();
    for (const year of [y - 1, y, y + 1]) {
      const p = peakTime(s, year);
      if (p == null) continue;
      const days = Math.round((p - now) / D);
      let v = null;
      if (days >= 4 && days <= s.lead) v = { s: clamp(0.35 + 0.65 * (1 - days / s.lead), 0, 1), text: `Сезон: ${s.name} через ${days} дн. — спрос обычно растёт` };
      else if (days >= 0 && days < 4) v = { s: -0.2, text: `Сезон: ${s.name} почти наступил — самое время продавать, а не покупать` };
      else if (days < 0 && days >= -14) v = { s: -0.7, text: `Сезон: ${s.name} прошёл — после праздника цены обычно снижаются` };
      if (v && (!best || Math.abs(v.s) > Math.abs(best.s))) best = { ...v, id: s.id, name: s.name, days };
    }
  }
  return best;
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

// Learned from the bot's own history: for every past holiday it saw, how much the median sale price of each gift
// changed from the start of the run-up (peak − lead) to the peak. {seasonId: {k: {pct, year}}}; the latest year wins.
export function learnSeasons(rows, now) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.k)) by.set(r.k, new Map()); by.get(r.k).set(r.day, r.med); }
  const around = (m, t, span) => { const v = []; for (let d = -span; d <= span; d++) { const x = m.get(iso(t + d * D)); if (x > 0) v.push(x); } return median(v); };
  const out = {};
  const y0 = new Date(now).getUTCFullYear();
  for (const s of SEASONS) for (const year of [y0 - 2, y0 - 1, y0]) {
    const p = peakTime(s, year);
    if (p == null || p > now - 2 * D) continue;
    for (const g of s.gifts) {
      const k = shortName(g), m = by.get(k);
      if (!m) continue;
      const before = around(m, p - s.lead * D, 3), at = around(m, p - 2 * D, 2);
      if (before > 0 && at > 0) (out[s.id] ??= {})[k] = { pct: Math.round((at / before - 1) * 1000) / 10, year };
    }
  }
  return out;
}

// Pure scoring: rows = [{k, day, med, sales_n}] for the last ~30 days; floors = {k: lowest listing, GRAM}.
export function rank(rows, floors, names, thumbs, now, limit = 12, learned = {}) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.k)) by.set(r.k, []); by.get(r.k).push(r); }
  const cut7 = iso(now - 7 * D), cut14 = iso(now - 14 * D);
  const out = [];
  for (const name of names) {
    const k = shortName(name), list = (by.get(k) ?? []).sort((a, b) => (a.day < b.day ? -1 : 1));
    const floor = Number(floors?.[k]);
    if (!(floor > 0)) continue;
    const recent = list.filter((r) => r.day >= cut7 && r.med > 0).map((r) => r.med);
    const prior = list.filter((r) => r.day < cut7 && r.day >= cut14 && r.med > 0).map((r) => r.med);
    const med14 = median(list.filter((r) => r.day >= cut14 && r.med > 0).map((r) => r.med));
    const sales14 = list.filter((r) => r.day >= cut14).reduce((a, r) => a + (r.sales_n || 0), 0);
    if (!(med14 > 0) || sales14 < 5) continue;                       // not enough sales to judge, and too hard to resell
    const mom = recent.length >= 2 && prior.length >= 2 ? avg(recent) / avg(prior) - 1 : null;
    const disc = floor / med14 - 1;                                     // < 0: listed below what it sells for
    const season = seasonOf(name, now);
    const past = season ? learned?.[season.id]?.[k] : null;            // real growth seen last time, when the bot has it
    if (season && past) {
      if (season.s > 0) season.s = clamp(past.pct / 25, -1, 1) * (0.35 + 0.65 * season.s);
      season.text += ` (в ${past.year} г. за этот период: ${past.pct > 0 ? "+" : ""}${past.pct}%)`;
    }
    const liq = clamp(sales14 / 40, 0, 1);
    let sc = 0.30 * clamp((mom ?? 0) / 0.2, -1, 1) + 0.30 * clamp(-disc / 0.15, -1, 1) + 0.30 * (season?.s ?? 0);
    sc *= 0.5 + 0.5 * liq;
    const up = Math.max(mom ?? 0, 0) * 0.5 + (past && season?.s > 0 ? Math.max(past.pct, 0) / 100 : Math.max(season?.s ?? 0, 0) * 0.12);
    const target = Math.max(med14 * (1 + up), floor);
    const profit = target / floor - 1;
    const why = [];
    if (season && season.s > 0) why.push(season.text);
    if (disc <= -0.03) why.push(`Дешевле последних продаж на ${Math.round(-disc * 100)}%: ${floor} против медианы ${+med14.toFixed(2)}`);
    if (mom != null && mom >= 0.03) why.push(`Медиана продаж выросла на ${Math.round(mom * 100)}% за неделю`);
    if (liq >= 0.5) why.push(`Ликвидно: ${sales14} продаж за 14 дней`);
    if (season && season.s < 0) why.push(season.text);
    if (sc <= 0.05 || profit < 0.03) continue;
    out.push({ k, name, img: thumbs?.[k] ?? `https://fragment.com/file/gifts/${k}/thumb.webp`, floor, target: +target.toFixed(2), profit: Math.round(profit * 1000) / 10,
      pts: list.filter((r) => r.med > 0).map((r) => [Date.parse(r.day + "T12:00:00Z"), r.med]), score: Math.round(sc * 100), sales14, mom: mom == null ? null : Math.round(mom * 1000) / 10, season: season ? { name: season.name, days: season.days, past: past ?? null } : null, why });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

// Rank by recorded trading activity, using complete UTC days for the comparison.
export async function bestList(env, names, now) {
  const cached = await kvJson(env, "best_market_activity", null);
  if (cached && now - cached.at < 30 * 60e3) return cached;
  const [snapshot, thumbs] = await Promise.all([kvJson(env, "floors", null), kvJson(env, "thumbs", {})]);
  const today = iso(now), cutoff = iso(now - 14 * D), week = iso(now - 7 * D);
  const rows = (await env.DB.prepare("SELECT day, k, med, sales_n FROM daily WHERE day>=? AND day<? AND med>0 ORDER BY day").bind(iso(now - 30 * D), today).all()).results;
  const grouped = Map.groupBy(rows, row => row.k);
  const items = [];
  for (const name of names) {
    const k = shortName(name);
    const list = grouped.get(k) ?? [];
    const recent = list.filter(row => row.day >= cutoff);
    const sales14 = recent.reduce((count,row) => count + row.sales_n, 0);
    if (sales14 < 5) continue;
    const previous = recent.filter(row => row.day < week);
    const current = recent.filter(row => row.day >= week);
    const change = current.length >= 3 && previous.length >= 3
      ? 100 * (median(current.map(row => row.med)) / median(previous.map(row => row.med)) - 1) : null;
    const floor = now - snapshot?.at <= 6 * 3600e3 ? Number(snapshot.map?.[k]) || null : null;
    items.push({ k, name, img: thumbs?.[k] ?? `https://fragment.com/file/gifts/${k}/thumb.webp`,
      sales14, floor, change, pts: list.map(row => [Date.parse(row.day + "T12:00:00Z"), row.med]) });
  }
  items.sort((a,b) => b.sales14 - a.sales14 || a.name.localeCompare(b.name));
  const result = { at: now, items: items.slice(0,12) };
  await kvSetJson(env, "best_market_activity", result);
  return result;
}
