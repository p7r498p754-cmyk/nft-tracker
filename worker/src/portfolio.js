// "Мои NFT": a private portfolio of the person's own gifts (PREMIUM only), with market appraisal built ONLY from recorded sales.
// Nothing here invents a price, a sale or a rarity: where data is missing the answer says so.
import { kvJson, kvGet, kvSet, kvSetJson, getUser, forUser } from "./db.js";
import { shortName } from "./card.js";
import { parseAttributes } from "./fragment.js";
import { since as salesSince, unionAll } from "./salesparts.js";
import { planOf } from "./plans.js";
import { enqueue } from "./outbox.js";

const DAY = 86400e3, HOUR = 3600e3;
export const MAX_GIFTS = 30;
export const CURS = ["GRAM", "STARS", "RUB", "USD"];
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only)", accept: "text/html" };


const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (sorted, q) => sorted[Math.floor((sorted.length - 1) * q)];
const round = (v, d = 4) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const norm = (s) => String(s ?? "").trim().toLowerCase();

// ---- input ------------------------------------------------------------------------------------
// "https://t.me/nft/PlushPepe-727", "tg://nft?slug=PlushPepe-727", "Plush Pepe 727", "Plush Pepe #727".
export function parseInput(text, names) {
  const raw = String(text ?? "").trim().slice(0, 200);
  let slug = null, number = null;
  const link = raw.match(/(?:t\.me\/nft\/|nft\?slug=)([A-Za-z0-9_]+)-(\d{1,9})(?![\d])/i);
  if (link) { slug = link[1]; number = Number(link[2]); }
  else {
    const m = raw.match(/^(.+?)[\s#№\-–:]+(\d{1,9})$/);
    if (m) { slug = m[1]; number = Number(m[2]); }
  }
  if (!slug || !Number.isInteger(number) || number < 1) return { error: "Не удалось разобрать подарок. Вставьте ссылку вида t.me/nft/PlushPepe-727 или напишите: Plush Pepe 727." };
  const want = shortName(slug);
  const name = (names ?? []).find((n) => shortName(n) === want);
  if (!name) return { error: "Коллекция «" + slug.slice(0, 40) + "» не найдена среди известных коллекций." };
  return { name, number };
}
const gidOf = (name, number) => shortName(name) + "-" + number;

// ---- the gift itself (public pages only) -------------------------------------------------------
export function parseTelegramPage(html) {
  const out = {};
  for (const [key, label] of [["model", "Model"], ["backdrop", "Backdrop"], ["symbol", "Symbol"]]) {
    const m = html.match(new RegExp("<th>" + label + "</th><td>\\s*([^<]+?)\\s*<mark>\\s*([\\d.]+)\\s*%", "i"));
    if (m) { out[key] = m[1].replace(/&amp;/g, "&").trim().slice(0, 80); (out.rarity ??= {})[key] = Number(m[2]); }
  }
  const q = html.match(/<th>Quantity<\/th><td>\s*([\d\s ]+)\/([\d\s ]+)\s*issued/i);
  if (q) out.issued = q[1].replace(/\D/g, "") + "/" + q[2].replace(/\D/g, "");
  return out;
}

// -> { found: true, model, backdrop, symbol, rarity:{...}, issued } | { found: false } (the gift does not exist) | { unavailable: true }
export async function lookupGift(name, number) {
  const slug = shortName(name) + "-" + number;
  let reachable = false, missing = false;
  const sources = [
    ["https://fragment.com/gift/" + slug, parseAttributes],
    ["https://t.me/nft/" + String(name).replace(/[^A-Za-z0-9]/g, "") + "-" + number, parseTelegramPage],
  ];
  for (const [url, parse] of sources) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(7000) });
      if (res.ok) { reachable = true; const a = parse(await res.text()); if (a.model) return { found: true, ...a }; }
      else if (res.status === 404) missing = true;
    } catch { /* try the next source */ }
  }
  // "does not exist" only when a source said 404; a page without readable attributes is "unavailable", never a verdict.
  return missing && !reachable ? { found: false } : { unavailable: true };
}

// ---- money ------------------------------------------------------------------------------------
export async function ratesOf(env) {
  const r = await kvJson(env, "rates", null), c = await kvJson(env, "crypto", null);
  return { gram_rub: r?.gram_rub > 0 ? r.gram_rub : null, star_rub: r?.star_rub > 0 ? r.star_rub : null, usd_rub: c?.usd_rub > 0 ? c.usd_rub : null };
}
// The purchase price in GRAM, or null when it cannot be converted (no rate): then it is left out of totals instead of guessed.
export function toGram(price, cur, rt) {
  if (!(price > 0)) return null;
  if (cur === "GRAM") return price;
  if (!rt.gram_rub) return null;
  if (cur === "RUB") return price / rt.gram_rub;
  if (cur === "STARS") return rt.star_rub ? price * rt.star_rub / rt.gram_rub : null;
  if (cur === "USD") return rt.usd_rub ? price * rt.usd_rub / rt.gram_rub : null;
  return null;
}

// ---- appraisal (pure) ---------------------------------------------------------------------------
// rows: recorded sales of the same collection+model {price, at, backdrop, symbol}. Types:
//   exact – same backdrop and pattern, ≥3 sales in 30 days; model – same model, ≥5 sales in 14 days (backdrop and pattern NOT priced).
function pickBand(pool, now, capture) {
  const med = median(pool.map((r) => r.price));
  const mad = median(pool.map((r) => Math.abs(r.price - med)));
  const limit = mad > 0 ? 3 * 1.4826 * mad : med * 0.25;
  const kept = pool.filter((r) => Math.abs(r.price - med) <= limit);
  if (!kept.length) return null;
  capture?.(kept);
  const prices = kept.map((r) => r.price).sort((a, b) => a - b);
  const value = median(prices);
  if (!(value > 0)) return null;
  return { value, lo: Math.min(pct(prices, 0.25), value), hi: Math.max(pct(prices, 0.75), value), n: kept.length, excluded: pool.length - kept.length, newest: Math.max(...kept.map((r) => r.at)) };
}
export function appraise(gift, rows, now, coll = [], capture) {
  const tiers = [
    ["exact", 3, 30, (r) => norm(r.backdrop) === norm(gift.backdrop) && norm(r.symbol) === norm(gift.symbol) && gift.backdrop && gift.symbol],
    ["model", 5, 14, () => true],
    ["model_lite", 2, 14, () => true],                                  // few sales of this model: shown, but always "low" confidence
  ];
  const seen = [];
  for (const [tier, need, days, ok] of tiers) {
    const pool = rows.filter((r) => r.price > 0 && now - r.at <= days * DAY && now - r.at >= 0 && ok(r));
    seen.push(`${tier === "exact" ? "с тем же фоном и узором" : "той же модели"}: ${pool.length} за ${days} дн.`);
    if (tier === "model_lite" && pool.length >= need && seen.length) { const r = pickBand(pool, now, capture); if (r) return { ...r, tier, confidence: "low", trend: null }; }
    if (pool.length < need) continue;
    const med = median(pool.map((r) => r.price));
    const mad = median(pool.map((r) => Math.abs(r.price - med)));
    const limit = mad > 0 ? 3 * 1.4826 * mad : med * 0.25;
    const kept = pool.filter((r) => Math.abs(r.price - med) <= limit);
    if (kept.length < need) continue;
    const prices = kept.map((r) => r.price).sort((a, b) => a - b);
    const value = median(prices);
    if (!(value > 0)) continue;
    const lo = pct(prices, 0.25), hi = pct(prices, 0.75);
    const newest = Math.max(...kept.map((r) => r.at));
    const age = now - newest;
    let score = (kept.length >= 8 ? 2 : kept.length >= 4 ? 1 : 0) + (age <= DAY ? 2 : age <= 3 * DAY ? 1 : age > 7 * DAY ? -1 : 0) + (tier === "exact" ? 1 : 0);
    const spread = (hi - lo) / value; score += spread <= 0.25 ? 1 : spread > 0.6 ? -1 : 0;
    const dayAgo = rows.filter((r) => now - r.at <= DAY && r.price > 0).map((r) => r.price);
    const prev = rows.filter((r) => now - r.at > DAY && now - r.at <= 8 * DAY && r.price > 0).map((r) => r.price);
    const trend = dayAgo.length >= 2 && prev.length >= 3 ? (median(dayAgo) / median(prev) - 1) * 100 : null;
    capture?.(kept);
    return { value, lo: Math.min(lo, value), hi: Math.max(hi, value), tier, n: kept.length, excluded: pool.length - kept.length, newest,
      confidence: score >= 4 ? "high" : score >= 2 ? "medium" : "low", trend: trend == null ? null : round(trend, 1) };
  }
  // last resort: the collection as a whole (model, backdrop and pattern NOT priced) — a rough guide only
  const cpool = coll.filter((r) => r.price > 0 && now - r.at <= 14 * DAY && now - r.at >= 0);
  seen.push(`по коллекции: ${cpool.length} за 14 дн.`);
  if (cpool.length >= 5) { const r = pickBand(cpool, now, capture); if (r) return { ...r, tier: "collection", confidence: "low", trend: null }; }
  return { value: null, reason: "Недостаточно продаж для оценки (" + seen.join("; ") + "). Нужно: ≥2 продажи этой модели или ≥5 продаж коллекции за 14 дней." };
}

// ---- reading market data (shared, cached per request) --------------------------------------------
export async function modelRows(env, name, model, now, cache = new Map()) {
  const key = name + "|" + model;
  if (!cache.has(key)) {
    const from = await salesSince(env, now - 30 * DAY);
    cache.set(key, model ? (await env.DB.prepare(`SELECT price, at, backdrop, symbol FROM ${from} WHERE name=? AND model=? AND price>0 AND at>? ORDER BY at`)
      .bind(name, model, now - 30 * DAY).all()).results : []);
  }
  return cache.get(key);
}

export async function collRows(env, name, now, cache = new Map()) {
  const key = "C|" + name;
  if (!cache.has(key)) {
    const from = await salesSince(env, now - 14 * DAY);
    cache.set(key, (await env.DB.prepare(`SELECT price, at, model, backdrop, symbol FROM ${from} WHERE name=? AND price>0 AND at>? ORDER BY at DESC LIMIT 2000`).bind(name, now - 14 * DAY).all()).results);
  }
  return cache.get(key);
}

// Recorded sales of THIS gift only: rows are matched by the gift's own number (stored since this feature shipped), never by model.
export async function giftSales(env, name, number, now) {
  const parts = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sd\\_%' ESCAPE '\\' AND sql LIKE '%serial%'").all()).results
    .map((r) => r.name).filter((n) => /^sd_([0-9]+|base)$/.test(n));
  if (!parts.length) return [];
  const sql = unionAll(parts.map((p) => `SELECT at, price FROM ${p} WHERE name=?1 AND serial=?2 AND price>0`), "at, price") + " ORDER BY at DESC LIMIT 50";
  return (await env.DB.prepare(sql).bind(name, String(number)).all()).results;
}

const DATA_NOTE = "Цены из реальных продаж Portals, записанных ботом; история накапливается с момента запуска раздела.";

// Everything about one gift for its card.
export async function giftCard(env, g, now, cache = new Map(), rt = null) {
  const rows = await modelRows(env, g.name, g.model, now, cache);
  const coll = await collRows(env, g.name, now, cache);
  const ap = appraise(g, rows, now, coll);
  const floors = (await kvJson(env, "floors", null))?.map ?? {};
  const k = shortName(g.name);
  const own = await giftSales(env, g.name, g.number, now);
  const lastOwn = own[0] ?? null;
  const buyGram = toGram(g.buy_price, g.buy_cur, rt ?? await ratesOf(env));
  const modelPrices = rows.filter((r) => now - r.at <= 14 * DAY).map((r) => r.price);
  const change = ap.value && buyGram ? round((ap.value / buyGram - 1) * 100, 1) : null;
  return {
    gid: g.gid, name: g.name, number: g.number, k, slug: k + "-" + g.number,
    model: g.model, backdrop: g.backdrop, symbol: g.symbol, issued: g.issued,
    rarity: { model: g.r_model, backdrop: g.r_backdrop, symbol: g.r_symbol },
    buy: { price: g.buy_price, cur: g.buy_cur, at: g.buy_at, gram: round(buyGram) },
    appraisal: ap.value ? { value: round(ap.value), lo: round(ap.lo), hi: round(ap.hi), confidence: ap.confidence, tier: ap.tier, n: ap.n, excluded: ap.excluded, newest: ap.newest, trend: ap.trend }
      : { value: null, reason: ap.reason },
    collection_floor: floors[k] ?? null,
    model_sales_low: modelPrices.length ? round(Math.min(...modelPrices)) : null,
    model_sales_n: modelPrices.length,
    own_sales: { n: own.length, last: lastOwn ? { at: lastOwn.at, price: round(lastOwn.price) } : null },
    last_vs_value: lastOwn && ap.value ? round((ap.value / lastOwn.price - 1) * 100, 1) : null,
    pnl_pct: change, pnl_gram: ap.value && buyGram ? round(ap.value - buyGram) : null,
    alerts: safeJson(g.alerts), added_at: g.added_at,
    links: { telegram: "https://t.me/nft/" + String(g.name).replace(/[^A-Za-z0-9]/g, "") + "-" + g.number },
    media: "https://nft.fragment.com/gift/" + k + "-" + g.number,
    source: DATA_NOTE,
  };
}
const safeJson = (s) => { try { const v = JSON.parse(s || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };

// ---- storage ----------------------------------------------------------------------------------
export const listGifts = async (env, uid) => (await env.DB.prepare("SELECT * FROM portfolio WHERE uid=? ORDER BY added_at DESC, id DESC").bind(uid).all()).results;
export const getGift = (env, uid, gid) => env.DB.prepare("SELECT * FROM portfolio WHERE uid=? AND gid=?").bind(uid, gid).first();

function cleanBuy(b) {
  const price = b.price === "" || b.price == null ? null : Number(String(b.price).replace(",", "."));
  if (price !== null && !(Number.isFinite(price) && price > 0 && price < 1e12)) return { error: "Стоимость покупки должна быть положительным числом." };
  const cur = price === null ? null : String(b.cur ?? "GRAM").toUpperCase();
  if (cur && !CURS.includes(cur)) return { error: "Неизвестная валюта." };
  let at = null;
  if (b.date) { at = Date.parse(String(b.date).slice(0, 10) + "T00:00:00Z"); if (!Number.isFinite(at) || at > Date.now() + DAY) return { error: "Дата покупки указана неверно." }; }
  return { price, cur, at };
}

export async function addGift(env, uid, body, names, now) {
  const p = parseInput(body.input, names);
  if (p.error) return { error: p.error };
  const buy = cleanBuy(body); if (buy.error) return buy;
  const gid = gidOf(p.name, p.number);
  if (await getGift(env, uid, gid)) return { error: "Этот подарок уже в вашем портфеле." };
  if ((await env.DB.prepare("SELECT count(*) AS n FROM portfolio WHERE uid=?").bind(uid).first()).n >= MAX_GIFTS) return { error: "В портфеле может быть до " + MAX_GIFTS + " подарков." };
  const info = await lookupGift(p.name, p.number);
  if (info.found === false) return { error: "Такого подарка не существует: " + p.name + " #" + p.number + "." };
  const r = info.rarity ?? {};
  await env.DB.prepare("INSERT INTO portfolio(uid,gid,name,number,model,backdrop,symbol,r_model,r_backdrop,r_symbol,issued,buy_price,buy_cur,buy_at,added_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(uid, gid, p.name, p.number, info.model ?? null, info.backdrop ?? null, info.symbol ?? null, r.model ?? null, r.backdrop ?? null, r.symbol ?? null, info.issued ?? null, buy.price, buy.cur, buy.at, now).run();
  await rebuildWatch(env);
  return { ok: true, gid, attributes: Boolean(info.model), note: info.unavailable ? "Страницы подарка сейчас недоступны: модель, фон и узор появятся позже, оценка пока невозможна." : null };
}

export async function editGift(env, uid, body, now) {
  const g = await getGift(env, uid, String(body.gid ?? ""));
  if (!g) return { error: "Подарок не найден." };
  const buy = cleanBuy(body); if (buy.error) return buy;
  await env.DB.prepare("UPDATE portfolio SET buy_price=?, buy_cur=?, buy_at=? WHERE uid=? AND gid=?").bind(buy.price, buy.cur, buy.at, uid, g.gid).run();
  return { ok: true };
}
export async function deleteGift(env, uid, gid) {
  await env.DB.prepare("DELETE FROM portfolio WHERE uid=? AND gid=?").bind(uid, String(gid ?? "")).run();
  await rebuildWatch(env);
  return { ok: true };
}
export async function wipe(env, uid) {
  await env.DB.batch([env.DB.prepare("DELETE FROM portfolio WHERE uid=?").bind(uid), env.DB.prepare("DELETE FROM pf_hist WHERE uid=?").bind(uid)]);
  await rebuildWatch(env);
  return { ok: true };
}

// A gift whose attributes could not be read when it was added gets another try when it is opened.
export async function refreshAttributes(env, g) {
  if (g.model) return g;
  const info = await lookupGift(g.name, g.number);
  if (!info.found || !info.model) return g;
  const r = info.rarity ?? {};
  await env.DB.prepare("UPDATE portfolio SET model=?,backdrop=?,symbol=?,r_model=?,r_backdrop=?,r_symbol=?,issued=? WHERE id=?")
    .bind(info.model, info.backdrop ?? null, info.symbol ?? null, r.model ?? null, r.backdrop ?? null, r.symbol ?? null, info.issued ?? null, g.id).run();
  return { ...g, model: info.model, backdrop: info.backdrop ?? null, symbol: info.symbol ?? null, r_model: r.model ?? null, r_backdrop: r.backdrop ?? null, r_symbol: r.symbol ?? null, issued: info.issued ?? null };
}

// ---- alerts ------------------------------------------------------------------------------------
// {up:5, down:5 (percent), target:{price, dir:"above"|"below"} (GRAM), similar:true, cheaper:true}; state kept under `s`.
export function cleanAlerts(a, old = {}) {
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  const out = { s: old.s ?? {} };
  if (a.up != null) { const v = num(a.up, 1, 1000); if (v) out.up = v; }
  if (a.down != null) { const v = num(a.down, 1, 99); if (v) out.down = v; }
  if (a.target && num(a.target.price, 0.0001, 1e9)) out.target = { price: Number(a.target.price), dir: a.target.dir === "below" ? "below" : "above" };
  if (a.similar) out.similar = true;
  if (a.cheaper) out.cheaper = true;
  return out;
}
export async function setAlerts(env, uid, body) {
  const g = await getGift(env, uid, String(body.gid ?? ""));
  if (!g) return { error: "Подарок не найден." };
  const next = cleanAlerts(body.alerts ?? {}, safeJson(g.alerts));
  if (!(body.alerts?.up) ) delete next.s?.up_ref;
  await env.DB.prepare("UPDATE portfolio SET alerts=? WHERE uid=? AND gid=?").bind(JSON.stringify(next), uid, g.gid).run();
  await rebuildWatch(env);
  return { ok: true };
}

// kv "pf_watch": who wants to hear about which model, rebuilt when alerts change and hourly. Scan only reads this one value.
export async function rebuildWatch(env) {
  const total = (await env.DB.prepare("SELECT count(*) AS n FROM portfolio").first()).n;
  await kvSet(env, "pf_n", String(total));
  const rows = (await env.DB.prepare("SELECT uid, gid, name, number, model, alerts FROM portfolio WHERE alerts<>'{}' AND model IS NOT NULL").all()).results;
  const map = {};
  for (const r of rows) {
    const a = safeJson(r.alerts);
    if (!a.similar && !a.cheaper) continue;
    (map[r.name + "|" + r.model] ??= []).push({ u: r.uid, g: r.gid, n: r.number, s: a.similar ? 1 : 0, c: a.cheaper ? 1 : 0 });
  }
  await kvSetJson(env, "pf_watch", map);
  const m = memOf(env); m.watch = map; m.at = Date.now(); m.n = total;
}

const premiumNow = async (env, uid, now) => { const u = await getUser(env, uid); return u ? (await planOf(forUser(env, uid, u.data), now)).premium : false; };
const COOLDOWN = 6 * HOUR;
const fmtP = (v) => String(Math.round(v * 100) / 100);

// Called from the scan with this cycle's new sales and listings (already in memory): only gifts of the same model are looked at.
const mem = new WeakMap();        // env.DB → { watch, at, gate }: a Worker instance re-reads these from the database at most every 5 minutes
const memOf = (env) => mem.get(env.DB) ?? mem.set(env.DB, {}).get(env.DB);
// One read gives both values (a cold Worker instance has a budget of about 50 database calls per run).
async function loaded(env, now) {
  const m = memOf(env);
  if (!m.watch || now - m.at > 5 * 60e3) {
    const rows = (await env.DB.prepare("SELECT k, v FROM kv WHERE k IN ('pf_watch','pf_at','pf_n')").all()).results;
    const get = (k) => rows.find((r) => r.k === k)?.v;
    try { m.watch = JSON.parse(get("pf_watch") ?? "{}") ?? {}; } catch { m.watch = {}; }
    m.pfAt = Number(get("pf_at") ?? 0); m.n = Number(get("pf_n") ?? 0); m.at = now;
  }
  return m;
}
export async function onMarket(env, { sold = [], listings = [] }, now) {
  if (!sold.length && !listings.length) return;
  const m = await loaded(env, now);
  const watch = m.watch;
  if (!Object.keys(watch).length) return;
  const sent = []; let changed = false;
  const state = await kvJson(env, "pf_state", {});
  const fire = async (w, kind, text, ev) => {
    const key = w.g + "|" + w.u + "|" + kind, last = state[key] ?? 0;
    if (now - last < COOLDOWN) return;
    if (!(await premiumNow(env, w.u, now))) return;
    state[key] = now; changed = true;
    await enqueue(env, w.u, { text, keyboard: ev ? [[{ text: "Открыть лот ↗", url: ev }]] : undefined }, now, 1);
    sent.push(key);
  };
  for (const e of sold) for (const w of watch[e.name + "|" + e.model] ?? []) {
    if (!w.s || String(e.serial) === String(w.n)) continue;
    await fire(w, "sim", `🔔 <b>Продан похожий подарок</b>\n${esc(e.name)} · модель ${esc(e.model)}\nЦена: <b>${fmtP(e.price)} GRAM</b> (Portals)\nВаш подарок: ${esc(e.name)} #${w.n}`);
  }
  for (const e of listings) for (const w of watch[e.name + "|" + e.model] ?? []) {
    if (!w.c || String(e.number) === String(w.n) || !(e.price > 0)) continue;
    const g = await getGift(env, w.u, w.g); if (!g) continue;
    const ap = appraise(g, await modelRows(env, g.name, g.model, now), now, await collRows(env, g.name, now));
    if (!ap.value || e.price >= ap.value * 0.95) continue;               // only listings below the appraisal of the person's own gift
    await fire(w, "cheap", `🔔 <b>Появился более дешёвый аналог</b>\n${esc(e.name)} · модель ${esc(e.model)}\nЦена: <b>${fmtP(e.price)} GRAM</b>, ваша оценка: ${fmtP(ap.value)} GRAM`);
  }
  if (changed) await kvSetJson(env, "pf_state", Object.fromEntries(Object.entries(state).filter(([, t]) => now - t < DAY)));
}
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Hourly: value and price-threshold alerts + one snapshot of each portfolio per day (for the chart).
export async function hourly(env, now) {
  const m = await loaded(env, now);
  if (!m.n || now - m.pfAt < HOUR) return;          // nobody has a portfolio: no database work at all
  m.pfAt = now;
  await kvSet(env, "pf_at", String(now));
  const rows = (await env.DB.prepare("SELECT * FROM portfolio ORDER BY uid, id LIMIT 3000").all()).results;
  if (!rows.length) return;
  const cache = new Map(), rt = await ratesOf(env), day = Math.floor(now / DAY);
  const byUser = new Map();
  for (const r of rows) (byUser.get(r.uid) ?? byUser.set(r.uid, []).get(r.uid)).push(r);
  const have = new Set((await env.DB.prepare("SELECT uid FROM pf_hist WHERE day=?").bind(day).all()).results.map((r) => r.uid));
  const writes = [];
  for (const [uid, gifts] of byUser) {
    if (!(await premiumNow(env, uid, now))) continue;                       // after expiry: alerts and snapshots pause, data stays
    let value = 0, cost = 0, valued = 0;
    for (const g of gifts) {
      const buyGram = toGram(g.buy_price, g.buy_cur, rt);
      if (buyGram) cost += buyGram;
      if (!g.model) continue;
      const ap = appraise(g, await modelRows(env, g.name, g.model, now, cache), now, await collRows(env, g.name, now, cache));
      if (!ap.value) continue;
      value += ap.value; valued++;
      const a = safeJson(g.alerts); let dirty = false;
      const s = a.s ?? (a.s = {});
      const say = async (text) => { await enqueue(env, uid, { text }, now, 1); };
      if (a.up || a.down) {
        if (!(s.ref > 0)) { s.ref = ap.value; dirty = true; }
        else if (a.up && ap.value >= s.ref * (1 + a.up / 100)) { await say(`📈 <b>${esc(g.name)} #${g.number}</b> подорожал: оценка ${fmtP(ap.value)} GRAM (было ${fmtP(s.ref)}, +${fmtP((ap.value / s.ref - 1) * 100)}%). Оценка по реальным продажам, не гарантия цены.`); s.ref = ap.value; dirty = true; }
        else if (a.down && ap.value <= s.ref * (1 - a.down / 100)) { await say(`📉 <b>${esc(g.name)} #${g.number}</b> подешевел: оценка ${fmtP(ap.value)} GRAM (было ${fmtP(s.ref)}, ${fmtP((ap.value / s.ref - 1) * 100)}%). Оценка по реальным продажам, не гарантия цены.`); s.ref = ap.value; dirty = true; }
      }
      if (a.target) {
        const hit = a.target.dir === "below" ? ap.value <= a.target.price : ap.value >= a.target.price;
        if (hit && !s.hit) { await say(`🎯 <b>${esc(g.name)} #${g.number}</b>: оценка ${fmtP(ap.value)} GRAM ${a.target.dir === "below" ? "ниже" : "выше"} заданных ${fmtP(a.target.price)} GRAM.`); s.hit = 1; dirty = true; }
        else if (!hit && s.hit) { delete s.hit; dirty = true; }
      }
      if (dirty) writes.push(env.DB.prepare("UPDATE portfolio SET alerts=? WHERE id=?").bind(JSON.stringify(a), g.id));
    }
    if (!have.has(uid) && valued) writes.push(env.DB.prepare("INSERT OR IGNORE INTO pf_hist(uid,day,value,cost,valued,total) VALUES (?,?,?,?,?,?)").bind(uid, day, round(value), round(cost), valued, gifts.length));
  }
  for (let i = 0; i < writes.length; i += 50) await env.DB.batch(writes.slice(i, i + 50));
  await rebuildWatch(env);
}

// ---- portfolio view ------------------------------------------------------------------------------
export async function portfolioView(env, uid, now) {
  const rt = await ratesOf(env), cache = new Map();
  let gifts = await listGifts(env, uid);
  gifts = await Promise.all(gifts.map((g) => refreshAttributes(env, g)));
  const cards = [];
  for (const g of gifts) cards.push(await giftCard(env, g, now, cache, rt));
  let value = 0, cost = 0, valued = 0, costed = 0, pairedValue = 0, pairedCost = 0;
  for (const c of cards) {
    if (c.appraisal.value) { value += c.appraisal.value; valued++; }
    if (c.buy.gram) { cost += c.buy.gram; costed++; }
    if (c.appraisal.value && c.buy.gram) { pairedValue += c.appraisal.value; pairedCost += c.buy.gram; }
  }
  const ranked = cards.filter((c) => c.appraisal.value);
  const moves = cards.filter((c) => c.pnl_pct != null);
  const top = ranked.length ? ranked.reduce((a, b) => (b.appraisal.value > a.appraisal.value ? b : a)) : null;
  const best = moves.length ? moves.reduce((a, b) => (b.pnl_pct > a.pnl_pct ? b : a)) : null;
  const worst = moves.length ? moves.reduce((a, b) => (b.pnl_pct < a.pnl_pct ? b : a)) : null;
  const brief = (c) => c && { gid: c.gid, name: c.name, number: c.number, value: c.appraisal.value, pnl_pct: c.pnl_pct };
  return {
    rates: rt, gifts: cards,
    summary: { count: cards.length, valued, costed, value: round(value), cost: round(cost),
      pnl: costed && pairedCost ? round(pairedValue - pairedCost) : null, pnl_pct: pairedCost ? round((pairedValue / pairedCost - 1) * 100, 1) : null,
      top: brief(top), best: best && best.pnl_pct > 0 ? brief(best) : null, worst: worst && worst.pnl_pct < 0 ? brief(worst) : null,
      note: valued < cards.length ? (cards.length - valued) + " из " + cards.length + " подарков без оценки (мало продаж): в сумму не входят." : null },
    max: MAX_GIFTS,
  };
}

const PERIOD_DAYS = { "24h": 1, "7d": 7, "30d": 30, "90d": 90, all: 3650 };
// Portfolio value over time: daily snapshots of the person's portfolio (accumulating) plus, for the last 14 days, a retrospective
// estimate from the recorded daily medians of each model (labelled as such).
export async function portfolioChart(env, uid, period, now) {
  const days = PERIOD_DAYS[period]; if (!days) return { error: "period" };
  const snaps = (await env.DB.prepare("SELECT day, value, cost, valued, total FROM pf_hist WHERE uid=? AND day>=? ORDER BY day").bind(uid, Math.floor((now - days * DAY) / DAY)).all()).results;
  const gifts = await listGifts(env, uid);
  const cache = new Map(), horizon = Math.min(days, 14), pts = new Map();
  let nowValued = 0;
  for (const g of gifts) if (appraise(g, await modelRows(env, g.name, g.model, now, cache), now, await collRows(env, g.name, now, cache)).value) nowValued++;
  for (const g of gifts) {
    const rows = await modelRows(env, g.name, g.model, now, cache), crows = await collRows(env, g.name, now, cache);
    for (let d = 0; d <= horizon; d++) {
      const t = now - d * DAY, ap = appraise(g, rows.filter((r) => r.at <= t), t, crows.filter((r) => r.at <= t));
      if (!ap.value) continue;
      const day = Math.floor(t / DAY), cur = pts.get(day) ?? { value: 0, valued: 0 };
      cur.value += ap.value; cur.valued++; pts.set(day, cur);
    }
  }
  const real = new Map(snaps.map((s) => [s.day, { t: s.day * DAY, value: s.value, valued: s.valued, src: "snapshot" }]));
  for (const [day, p] of pts) if (!real.has(day) && nowValued && p.valued === nowValued) real.set(day, { t: day * DAY, value: round(p.value), valued: p.valued, src: "model_median" });
  const points = [...real.values()].sort((a, b) => a.t - b.t);
  const first = points[0], last = points[points.length - 1];
  return { period, points, change_pct: first && last && first.value > 0 && points.length > 1 ? round((last.value / first.value - 1) * 100, 1) : null,
    note: "Точки «snapshot» — ежедневные снимки вашего портфеля; «model_median» — оценка за последние 14 дней по медианам продаж моделей (учитываются только дни, когда оценены все подарки, имеющие оценку сейчас)." };
}

// One gift: sales of this gift, sales of the same model by day, comparison with similar gifts.
export async function giftDetail(env, uid, gid, period, now) {
  const row = await getGift(env, uid, gid); if (!row) return { error: "not found" };
  const g = await refreshAttributes(env, row);
  const rt = await ratesOf(env), cache = new Map();
  const card = await giftCard(env, g, now, cache, rt);
  const days = Math.min(PERIOD_DAYS[period] ?? 7, 30);
  const rows = g.model ? await modelRows(env, g.name, g.model, now, cache) : [];
  const inWin = rows.filter((r) => now - r.at <= days * DAY);
  const step = days <= 1 ? HOUR : DAY, by = new Map();
  for (const r of inWin) { const b = Math.floor(r.at / step) * step; (by.get(b) ?? by.set(b, []).get(b)).push(r.price); }
  const series = [...by].sort((a, b) => a[0] - b[0]).map(([t, p]) => ({ t, med: round(median(p)), lo: round(Math.min(...p)), hi: round(Math.max(...p)), n: p.length }));
  const prices = inWin.map((r) => r.price).sort((a, b) => a - b);
  const exact = inWin.filter((r) => norm(r.backdrop) === norm(g.backdrop) && norm(r.symbol) === norm(g.symbol));
  const own = await giftSales(env, g.name, g.number, now);
  const crows = (await collRows(env, g.name, now, cache)).filter((r) => now - r.at <= days * DAY);
  const cprices = crows.map((r) => r.price).sort((a, b) => a - b);
  const coll_stats = cprices.length ? { n: cprices.length, min: round(cprices[0]), max: round(cprices[cprices.length - 1]), median: round(median(cprices)), volume: round(cprices.reduce((x, v) => x + v, 0)), per_day: round(cprices.length / days, 2), models: new Set(crows.map((r) => r.model)).size } : null;
  const k = shortName(g.name);
  const daily = (await env.DB.prepare("SELECT day, med, floor_last FROM daily WHERE k=? ORDER BY day DESC LIMIT 365").bind(k).all()).results.reverse();
  const listed = await kvJson(env, "listed", {});
  return {
    card, rates: rt, period, window_days: days, coll_stats,
    model_stats: prices.length ? { n: prices.length, min: round(prices[0]), max: round(prices[prices.length - 1]), median: round(median(prices)),
      volume: round(prices.reduce((s, v) => s + v, 0)), per_day: round(prices.length / days, 2), exact_n: exact.length,
      liquidity: prices.length >= 10 ? (prices.length / days >= 3 ? "высокая" : "средняя") : prices.length >= 3 ? "низкая" : null } : null,
    series, own_sales: own.map((s) => ({ at: s.at, price: round(s.price) })),
    similar: exact.slice(-8).reverse().map((r) => ({ at: r.at, price: round(r.price), backdrop: r.backdrop, symbol: r.symbol })),
    collection_daily: daily.map((d) => ({ day: d.day, med: round(d.med), floor: round(d.floor_last) })),
    markets: { portals: { floor: card.collection_floor, lots: listed.portals?.[k]?.[0] ?? null }, fragment: { floor: null, lots: listed.fragment?.[k]?.[0] ?? null } },
    notes: ["Источник цен продаж: Portals (реальные сделки, записанные ботом), валюта GRAM. Окно: " + (days === 1 ? "24 часа" : days + " дн.") + ".",
      "История конкретного подарка накапливается с момента запуска раздела: раньше сделок по номеру бот не записывал.",
      "Сравнение маркетплейсов: цена на Fragment по коллекции ботом не сохраняется, показано только число лотов."],
  };
}
