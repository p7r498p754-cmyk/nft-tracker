// «🔥 Лучшие предложения»: lots with the biggest discount to the market estimate, right now.
// Reads the listings the per-minute scan already collected (no Portals requests), tops up live only if too few.
import { kvJson, kvSetJson } from "./db.js";
import { estimate } from "./valuation.js";
import { Portals } from "./portals.js";
import { esc } from "./telegram.js";
import { fmt, grouped, linkTemplate, lotUrl, shortName, stars } from "./card.js";
import { mutedSet } from "./prefs.js";

const RECENT_KEY = "recent";
const RECENT_MS = 3 * 3600e3;
const RECENT_MAX = 200;
const CACHE_MS = 120e3;
const MIN_LISTINGS = 30;
const CANDIDATES = 40;
const TOP = 14;          // computed once for everyone; each person sees their own top 8 without hidden collections
const MIN_DISCOUNT = 5;
const DAY = 86400e3;

// compact tuple <-> event
const pack = (e) => [e.id, e.name, e.model, e.backdrop, e.symbol, e.price, e.at, e.number ?? ""];
const unpack = (t) => ({ market: "portals", id: t[0], name: t[1], model: t[2], backdrop: t[3], symbol: t[4], price: t[5], at: t[6],
                         number: t[7], type: "listing", photo: null, link: null });

// Called by the scan every minute: keeps the last 3 hours of Portals listings (max 200) in one small row.
export async function remember(env, listings, now) {
  const fresh = listings.filter((e) => e.market === "portals" && (e.type === "listing" || e.type === "price_update") && e.at <= now);
  if (!fresh.length) return;
  const saved = await kvJson(env, RECENT_KEY, []);
  const seen = new Set();
  const merged = [...fresh.map(pack), ...(Array.isArray(saved) ? saved : [])]
    .filter((t) => now - t[6] <= RECENT_MS)
    .sort((a, b) => b[6] - a[6])
    .filter((t) => { const k = `${t[0]}|${t[5]}`; return seen.has(k) ? false : (seen.add(k), true); })
    .slice(0, RECENT_MAX);
  await kvSetJson(env, RECENT_KEY, merged);
}

// Sales of one collection AND model for the last 14 days: uses the (name, model, at) index, so only matching rows are read.
export const salesByModel = (env, now) => async (name, model) => {
  const rows = (await env.DB.prepare("SELECT gift_id,name,model,backdrop,symbol,price,at FROM sales WHERE name=? AND model=? AND at>? LIMIT 600")
    .bind(name, model, now - 14 * DAY).all()).results;
  return rows.map((r) => ({ id: r.gift_id, name: r.name, model: r.model, backdrop: r.backdrop, symbol: r.symbol,
                            price: r.price, at: r.at, type: "purchase", market: "portals" }));
};

export async function computeDeals(env, now, { force = false, portals = new Portals(env) } = {}) {
  const cached = await kvJson(env, "deals_cache", null);
  if (!force && cached?.at && now - cached.at < CACHE_MS) return cached;

  let recent = (await kvJson(env, RECENT_KEY, [])).filter((t) => now - t[6] <= RECENT_MS).map(unpack);
  if (recent.length < MIN_LISTINGS) {                      // right after a deploy: top up from Portals once
    try {
      const live = await portals.listings(5, null);
      const seen = new Set(recent.map((e) => `${e.id}|${e.price}`));
      recent = [...recent, ...live.filter((e) => !seen.has(`${e.id}|${e.price}`))];
    } catch { /* work with what we have */ }
  }
  const floors = (await kvJson(env, "floors", null))?.map ?? {};
  const ratio = (e) => (floors[shortName(e.name)] > 0 ? e.price / floors[shortName(e.name)] : 1);
  const candidates = recent.filter((e) => e.model).sort((a, b) => ratio(a) - ratio(b)).slice(0, CANDIDATES);

  const load = salesByModel(env, now);
  const memo = new Map();
  const rows = [];
  for (const ev of candidates) {
    const key = `${ev.name}|${ev.model}`;
    if (!memo.has(key)) memo.set(key, await load(ev.name, ev.model));
    const est = estimate(ev, memo.get(key), now);
    if (!est) continue;
    const discount = ((est.value - ev.price) / est.value) * 100;
    if (discount < MIN_DISCOUNT) continue;
    rows.push({ ev, discount, value: est.value, sales: est.sales, tier: est.tier,
                score: discount - (est.tier === "model" ? 10 : 0) });
  }
  rows.sort((a, b) => b.score - a.score);
  const top = rows.slice(0, TOP);
  let verified = null;
  try {
    if (top.length) verified = await portals.verify(top.map((r) => r.ev));
  } catch { /* better to show unverified lots, marked, than nothing */ }
  const result = {
    at: now, checked: candidates.length, verified: Boolean(verified),
    rows: top.filter((r) => !verified || verified.get(`${r.ev.id}|${r.ev.price}`)),
  };
  await kvSetJson(env, "deals_cache", result);
  return result;
}

export async function dealsScreen(env, now, force = false) {
  if ((await kvJson(env,"cycle",{})).portalsReason)
    return ["Portals на паузе. Выберите Telegram Market или Fragment в фильтрах.", [[{text:"Мои фильтры",callback_data:"m:filters"}]]];
  const res = await computeDeals(env, now, { force });
  const muted = await mutedSet(env);
  res.rows = res.rows.filter((r) => !muted.has(r.ev.name.toLowerCase())).slice(0, 8);
  const rates = await kvJson(env, "rates", null);
  const template = await linkTemplate(env);
  const lines = ["🔥 <b>Лучшие предложения сейчас</b>",
    "<i>Лоты Portals с самой большой скидкой к рыночной оценке (медиана недавних продаж такой же модели).</i>", ""];
  const kb = [];
  if (!res.rows.length) {
    lines.push("Сейчас нет лотов с заметной скидкой и достаточной историей продаж. Загляните позже или создайте фильтр: бот напишет сам.");
  }
  res.rows.forEach((r, i) => {
    const st = stars(r.ev.price, rates);
    lines.push(`${i + 1}. <b>${esc(r.ev.name)}</b>${r.ev.number ? ` #${esc(r.ev.number)}` : ""} · <b>−${Math.round(r.discount)}%</b>${r.discount >= 30 ? " 🔥" : ""}${r.tier === "model" ? " 🔸" : ""}`,
      `   ${fmt(r.ev.price)} GRAM${st ? ` (≈${grouped(st)} ⭐)` : ""} · оценка ${fmt(r.value)} · ${r.sales} прод.`);
    kb.push([{ text: `${i + 1} · ${r.ev.name}${r.ev.number ? " #" + r.ev.number : ""} · −${Math.round(r.discount)}%`.slice(0, 60), url: lotUrl(r.ev, template) }]);
  });
  const mins = Math.max(0, Math.floor((now - res.at) / 60e3));
  lines.push("", `🔸 — оценка по модели (фон и узор не учтены). Проверено лотов: ${res.checked}. Обновлено ${mins} мин назад${res.verified ? "" : " (наличие не перепроверено)"}.`);
  kb.push([{ text: "🔄 Обновить", callback_data: "d:refresh" }, { text: "⚡ Шаблоны фильтров", callback_data: "t:menu" }],
    [{ text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}
