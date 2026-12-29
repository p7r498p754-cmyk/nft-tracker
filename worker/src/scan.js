// One monitoring cycle, run by the cron trigger every minute.
import { addSales, expire } from "./salesparts.js";
import { onMarket, hourly as pfHourly } from "./portfolio.js";
import { kvGet, kvSet, kvJson, kvSetJson, ensureSchema, activeUsers, forUser, migrateLegacy, markSent, scanEnv, flushWrites, preloadSent } from "./db.js";
import { drain } from "./outbox.js";
import { shortName } from "./card.js";
import { recordFloors, recordSales } from "./history.js";
import { Portals, PlanUnavailable, hasPortals } from "./portals.js";
import { learn, run as runWatch, filters as loadFilters, sidOf, pausedUntil as watch_paused, telegramFilter } from "./watch.js";
import { remember, salesByModel } from "./deals.js";
import { flushNight, isQuiet } from "./prefs.js";
import { checkAlerts } from "./pricealerts.js";
import { maybeDigest } from "./digest.js";
import * as fragment from "./fragment.js";
import { HISTORY_DAYS } from "./valuation.js";
import { send, TgError } from "./telegram.js";

const LISTING_PAGES = 5;
const NOTICE_COOLDOWN = 12 * 3600e3;
const FAILURES_BEFORE_NOTICE = 5;
const LOCK_MS = 45e3;      // shorter than the cron period (60 s): the lock simply expires, so there is no second write to release it
const DAY = 86400e3;

// Recent sales of one collection and model (index name, model, at): only for lots that a discount filter is considering.
export const salesLoader = salesByModel;

const MAX_USERS_PER_CYCLE = 400;

// One parse per person per scan. `idle` = nothing to do for them this minute: no filter name matches any lot on the page, no stashed
// night lots, no price alerts, and today's summary was already sent (or is switched off). Idle people cost almost no CPU.
function inspect(u, events, now) {
  let d; try { d = typeof u.data === "string" ? JSON.parse(u.data) : u.data; } catch { d = null; }
  if (!d || typeof d !== "object") d = {};
  let f = []; try { f = JSON.parse(d.watch_filters ?? "[]"); } catch { /* none */ }
  if (!Array.isArray(f)) f = [];
  const live = f.filter((x) => x && !x.paused);
  let digestOn = true, hour = 9;
  try { const c = JSON.parse(d.digest ?? "null"); if (c) { digestOn = c.on !== false; if (Number.isInteger(c.hour) && c.hour >= 0 && c.hour < 24) hour = c.hour; } } catch { /* defaults */ }
  const tzRaw = d.tz === undefined || d.tz === null || d.tz === "" ? NaN : Number(d.tz);
  const tz = Number.isInteger(tzRaw) && tzRaw >= -12 && tzRaw <= 14 ? tzRaw : 6;
  const local = new Date(now + tz * 3600e3);
  const digestDue = digestOn && local.getUTCHours() >= hour && local.getUTCHours() < 23 && d.digest_day !== local.toISOString().slice(0, 10);
  const any = live.some((x) => !x.name);
  const names = new Set(live.filter((x) => x.name).map((x) => String(x.name).trim().toLowerCase()));
  const hit = any || events.some((ev) => names.has(String(ev.name ?? "").trim().toLowerCase()));
  const nightLots = d.night && d.night !== "[]";
  const alerts = d.price_alerts && d.price_alerts !== "[]";
  return { u, d, live, any, names, hit, idle: !hit && !nightLots && !alerts && !digestDue };
}

// Lots that at least one person's filter could match (by collection name), so the "already sent" read covers only those.
function candidateSids(people, events) {
  let any = false;
  const names = new Set();
  for (const p of people) { if (p.any) any = true; for (const n of p.names) names.add(n); }
  return events.filter((ev) => any || names.has(String(ev.name ?? "").trim().toLowerCase())).map(sidOf);
}
const wanted = (data, market) => {
  let d; try { d = typeof data === "string" ? JSON.parse(data) : data; } catch { return false; }
  if (!d || d.active === "0") return false;
  let f; try { f = JSON.parse(d.watch_filters ?? "[]"); } catch { return false; }
  return Array.isArray(f) && f.some((x) => !x.paused && (market === "telegram" ? telegramFilter(x) : market === "fragment" ? ["fragment", "any"].includes(x.market || "portals") : true));
};

// verify() results are shared by everybody in this cycle: one Portals request per lot, not per person.
function sharedPortals(portals) {
  const cache = new Map();
  return new Proxy(portals, { get(t, k) {
    if (k !== "verify") return typeof t[k] === "function" ? t[k].bind(t) : t[k];
    return async (lots) => {
      const need = lots.filter((e) => !cache.has(`${e.id}|${e.price}`));
      if (need.length) for (const [key, v] of await t.verify(need)) cache.set(key, v);
      return new Map(lots.map((e) => [`${e.id}|${e.price}`, cache.get(`${e.id}|${e.price}`) ?? false]));
    };
  } });
}

// One picture per collection for the Mini App (from the listings' photos); written only when something new shows up.
async function learnThumbs(env, listings) {
  const saved = await kvJson(env, "thumbs", {});
  let changed = false;
  for (const e of listings) {
    const k = shortName(e.name);
    if (k && e.photo && /^https:\/\//.test(e.photo) && !saved[k]) { saved[k] = e.photo; changed = true; }
  }
  if (changed) await kvSetJson(env, "thumbs", saved);
}

async function notice(env, key, text, now) {
  const last = Number(await kvGet(env, "notice:" + key, "0"));
  if (now - last < NOTICE_COOLDOWN) return;
  try {
    await send(env, Number(env.ADMIN_CHAT_ID || env.OWNER_CHAT_ID), text);
    await kvSet(env, "notice:" + key, now);
  } catch (e) {
    if (!(e instanceof TgError)) throw e;
  }
}

async function prune(env, now) {
  if (now - Number(await kvGet(env, "pruned_at", "0")) < 6 * 3600e3) return;
  const cutoff = now - (HISTORY_DAYS + 1) * DAY;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sent WHERE at<?").bind(Math.floor(cutoff / 1000)),
    env.DB.prepare("DELETE FROM updates_seen WHERE done=1 AND at<?").bind(now - 3 * DAY),
    env.DB.prepare("DELETE FROM sent_v2 WHERE at<?").bind(Math.floor((now - 7 * DAY) / 1000)),            // a lot older than a week is never offered again
    env.DB.prepare("DELETE FROM dead_letters WHERE at<?").bind(now - 30 * DAY),      // handled Telegram updates: only recent ones matter
  ]);
  await expire(env, now, cutoff);                                                  // whole day-tables are dropped: no per-row deletes
  const days = (await env.DB.prepare("SELECT count(DISTINCT day) AS d, COALESCE(sum(sales_n),0) AS n FROM daily WHERE day>=?").bind(new Date(now - 14 * DAY).toISOString().slice(0, 10)).first());
  await kvSetJson(env, "sales_count", { n: days.n, at: now });                     // sales of the last 14 days (from the daily summaries), shown in /status
  const popular = (await env.DB.prepare("SELECT name FROM daily WHERE day>=? AND name<>'' GROUP BY k ORDER BY sum(sales_n) DESC LIMIT 8")
    .bind(new Date(now - 14 * DAY).toISOString().slice(0, 10)).all()).results.map((r) => r.name);   // for the filter templates
  await kvSetJson(env, "popular", popular);
  await kvSet(env, "pruned_at", now);
}

// StarPrice: collection names and RUB rates for GRAM and Stars (every 6 hours, best effort).
// Floor price per collection for the card ("📊 Мин. цена коллекции"), every 15 minutes, best effort.
async function refreshFloors(env, portals, now) {
  const saved = await kvJson(env, "floors", null);
  if (saved?.at && now - saved.at < 15 * 60e3) return;
  try {
    const map = await portals.floors();
    if (Object.keys(map).length) { await kvSetJson(env, "floors", { at: now, map }); await recordFloors(env, map, now).catch(() => {}); }
  } catch { /* cards simply omit the floor */ }
}

// Rates for the Mini App's "Курсы" tab, every 5 minutes, best effort: coins from CoinGecko (top by market cap, with logos),
// the dollar rate from the Bank of Russia daily rates. Each source keeps its last good values if it fails.
export const FIAT = [["USD", "Доллар США"]];
const imgOk = (u) => (typeof u === "string" && /^https:\/\/(coin-images\.coingecko\.com|assets\.coingecko\.com|static\.coinpaprika\.com|assets\.coincap\.io)\//.test(u) ? u : null);
import { TOP, coinLogo, exchangeCoins } from "./marketdata.js";
export async function refreshCrypto(env, now) {
  const saved = (await kvJson(env, "crypto", null)) ?? {};
  if (saved.at && now - saved.at < 5 * 60e3) return;
  const next = { ...saved, at: now };
  const why = [];
  const coins = [
    ...exchangeCoins,
    async () => {                                              // CoinGecko: logos included
      const res = await fetch("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=50&page=1&price_change_percentage=24h", { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("CoinGecko HTTP " + res.status);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("CoinGecko: " + JSON.stringify(data).slice(0, 80));
      return data.filter((c) => c && Number(c.current_price) > 0).map((c) => ({
        sym: String(c.symbol ?? "").toUpperCase().slice(0, 10), name: String(c.name ?? "").slice(0, 40), usd: Number(c.current_price),
        chg: Number.isFinite(Number(c.price_change_percentage_24h)) ? Math.round(Number(c.price_change_percentage_24h) * 100) / 100 : null, img: imgOk(c.image) }));
    },
    async () => {                                              // Coinpaprika: fallback, logos from its static host
      const res = await fetch("https://api.coinpaprika.com/v1/tickers?quotes=USD", { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("Coinpaprika HTTP " + res.status);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Coinpaprika: ответ не список");
      return data.filter((c) => c && Number(c.rank) > 0 && Number(c.quotes?.USD?.price) > 0).sort((x, y) => x.rank - y.rank).slice(0, 50).map((c) => ({
        sym: String(c.symbol ?? "").toUpperCase().slice(0, 10), name: String(c.name ?? "").slice(0, 40), usd: Number(c.quotes.USD.price),
        chg: Number.isFinite(Number(c.quotes.USD.percent_change_24h)) ? Math.round(Number(c.quotes.USD.percent_change_24h) * 100) / 100 : null,
        img: /^[a-z0-9-]{1,60}$/.test(String(c.id ?? "")) ? `https://static.coinpaprika.com/coin/${c.id}/logo.png` : null }));
    },
  ];
  let ok = false;
  for (const source of coins) {
    try {
      const rows = await source();
      if (rows.length) { next.rows = rows; ok = true; break; }
      why.push("пустой ответ");
    } catch (e) { why.push(String(e?.message ?? e).slice(0, 80)); }
  }
  next.err_coins = ok ? null : why.join("; ") || "нет данных";       // an error only when no source answered this round
  next.coins_skipped = ok && why.length ? why.join("; ") : null;     // sources that refused before one answered (informational)
  try {
    const res = await fetch("https://www.cbr-xml-daily.ru/daily_json.js");
    if (!res.ok) throw new Error("HTTP " + res.status);
    const v = (await res.json()).Valute ?? {};
    const fiat = FIAT.map(([code, name]) => { const x = v[code]; const rub = Number(x?.Value) / Number(x?.Nominal || 1); const prev = Number(x?.Previous) / Number(x?.Nominal || 1);
      return { code, name, rub, chg: prev > 0 ? Math.round(((rub / prev) - 1) * 10000) / 100 : null }; }).filter((r) => r.rub > 0);
    if (fiat.length) { next.fiat = fiat; next.usd_rub = fiat.find((r) => r.code === "USD")?.rub ?? null; }
    next.err_fiat = null;
  } catch (e) { next.err_fiat = String(e?.message ?? e).slice(0, 120); }
  await kvSetJson(env, "crypto", next);                       // also records the reason when a source fails
}

async function refreshCollections(env, now) {
  if (now - Number(await kvGet(env, "collections_at", "0")) < 3600e3) return;          // hourly: GRAM and Stars rates in rubles stay fresh
  await kvSet(env, "collections_at", now);
  try {
    const res = await fetch("https://starprice.net/api/v1/gifts");
    const data = await res.json();
    const names = (data?.gifts ?? []).map((g) => g?.name).filter((n) => typeof n === "string" && n);
    await learn(env, names.map((name) => ({ name })));
    const { gram_rub: g, star_rub: s } = data?.rates ?? {};
    if (g > 0 && s > 0) await kvSetJson(env, "rates", { gram_rub: g, star_rub: s, at: now });
    if (s > 0) { const h = await kvJson(env, "hist:stars", []); h.push([now, s]); await kvSetJson(env, "hist:stars", h.slice(-1500)); }      // Stars chart accumulates from here
  } catch { /* the catalog also fills from market data */ }
}

export async function scan(env, now = Date.now(), portals = new Portals(env)) {
  await ensureSchema(env);
  await migrateLegacy(env);
  const lock = Number(await kvGet(env, "scan_lock", "0"));
  if (lock <= now && now - lock < LOCK_MS) return { skipped: "busy" };      // a lock stamped in the future is stale
  await kvSet(env, "scan_lock", now);
  const meta = await kvJson(env, "cycle", {});
  const rep = { listings: 0, sent: 0, newSales: 0, error: null };
  try {
    let sold = [], listings = [];
    const checkpoint = Number(await kvGet(env, "last_listing_at", "0"));
    const since = Math.max(now - 45 * 60e3, checkpoint);
    const hold = meta.portalsRetry > now && hasPortals(env);
    try {
      if (hold) throw new PlanUnavailable(meta.portalsReason);
      sold = await portals.purchases(2);
      listings = await portals.listings(LISTING_PAGES, since);
      delete meta.portalsRetry;
      delete meta.portalsReason;
    } catch (error) {
      if (!(error instanceof PlanUnavailable)) throw error;
      // Keep other markets, currency updates and the outgoing queue independent of Portals.
      meta.portalsReason = error.message;
      if (!hold) meta.portalsRetry = hasPortals(env) ? now + 15 * 60e3 : 0;
      rep.portalsPaused = true;
    }
    await addSales(env, sold, now);
    rep.newSales = sold.length;

    rep.listings = listings.length;
    await learn(env, [...listings, ...sold]);
    if (!rep.portalsPaused) await remember(env, listings, now);
    await learnThumbs(env, listings);
    await refreshCollections(env, now);
    if (!rep.portalsPaused) await refreshFloors(env, portals, now);
    await refreshCrypto(env, now);
    await recordSales(env, now).catch(() => {});
    const shared = sharedPortals(portals);
    const load = salesLoader(env, now);
    const memo = new Map();
    const salesFor = async (name, model) => {                       // one database read per collection+model for all users
      const k = `${name}|${model}`;
      if (!memo.has(k)) memo.set(k, await load(name, model));
      return memo.get(k);
    };
    let failed = false;
    const people = (await activeUsers(env)).slice(0, MAX_USERS_PER_CYCLE).map((u) => inspect(u, listings, now));
    const senv = scanEnv(env);                                      // writes are collected and saved in a few batches below
    await preloadSent(senv, candidateSids(people, listings));
    for (const { u, d, idle, live } of people) {
      if (idle && d.active !== "0" && !d.pause_until) continue;       // nothing to do for this person this minute
      const ue = forUser(senv, u.uid, d);
      try {
        const paused = (await watch_paused(ue, now)) || (await isQuiet(ue, now));
        if (!(await watch_paused(ue, now))) await flushNight(ue, shared, now, u.uid).catch(() => {});
        if ((await kvGet(ue, "active", "1")) !== "1") continue;
        if (!paused && !rep.portalsPaused) {                                               // alerts and the summary never disturb quiet hours or a pause
          await checkAlerts(ue, now, u.uid).catch(() => {});
          await maybeDigest(ue, shared, now, u.uid).catch(() => {});
        }
        if (!live.length) continue;                                   // no active filter (same as before: only Fragment-only people are caught by `wanted`)
        const out = await runWatch(ue, shared, listings, salesFor, now, u.uid);
        rep.sent += out.sent;
        if (out.error) { rep.error = out.error; failed = true; }
      } catch (e) {
        if (/D1_ERROR/.test(String(e?.message))) throw e;           // the database itself is down: stop the cycle
        console.log("user", u.uid, "failed:", e?.message ?? e);
      }
    }
    try { await flushWrites(senv); } catch (e) { rep.error = "Сохранение карточек: " + (e?.message ?? e); failed = true; }
    rep.delivered = await drain(env, 25, now).catch(() => 0);
    const newest = Math.max(0, ...listings.filter((e) => e.at <= now).map((e) => e.at));
    if (!portals.truncated && !failed && newest >= since) await kvSet(env, "last_listing_at", newest);
    await prune(env, now);
    await onMarket(env, { sold, listings }, now).catch(() => {});       // personal NFT alerts (PREMIUM): matches in memory, one kv read
    if (!rep.portalsPaused) await pfHourly(env, now).catch(() => {});
  } catch (e) {
    rep.error = e?.message ?? String(e);
  } finally {
    if (rep.error) await kvSet(env, "scan_lock", 0);          // after a failure the next scan may retry at once; otherwise the lock expires by itself
  }
  if (rep.error) {
    meta.failures = (meta.failures ?? 0) + 1;
    meta.error = rep.error;
    if (meta.failures >= FAILURES_BEFORE_NOTICE) {
      await notice(env, "scan_error", `⚠️ Мониторинг недоступен уже ${meta.failures} проверок подряд: ${rep.error}`, now);
    }
  } else {
    Object.assign(meta, { error: null, failures: 0, listings: rep.listings, sent: rep.sent });
    if (!rep.portalsPaused) meta.ok_at = now;
  }
  await kvSetJson(env, "cycle", meta);
  return rep;
}

// Fragment: separate invocation (own CPU budget), every second minute, only if a filter can match it.
export async function scanFragment(env, now = Date.now(), listFn = fragment.listings, market = "fragment", collection = null) {
  await ensureSchema(env);
  await migrateLegacy(env);
  const users = (await activeUsers(env)).filter((u) => wanted(u.data, market) && (!collection ||
    inspect(u, [], now).live.some(f => telegramFilter(f) && f.name.toLowerCase() === collection.toLowerCase()))).slice(0, MAX_USERS_PER_CYCLE);
  if (!users.length) { await drain(env, 25, now).catch(() => 0); return { skipped: `no ${market} filters` }; }
  const meta = await kvJson(env, market, {});
  const rep = { listings: 0, sent: 0, error: null };
  try {
    const events = await listFn(now);
    rep.listings = events.length;
    await learn(env, events);
    const load = salesLoader(env, now);
    const memo = new Map();
    const salesFor = async (name, model) => {
      const k = `${name}|${model}`;
      if (!memo.has(k)) memo.set(k, await load(name, model));
      return memo.get(k);
    };
    const senv = scanEnv(env);
    await preloadSent(senv, candidateSids(users.map((u) => inspect(u, events, now)), events));
    for (const u of users) {
      const ue = forUser(senv, u.uid, u.data);
      if ((await kvGet(ue, "active", "1")) !== "1") continue;
      if (market === "telegram") {
        // Each person starts with an independent baseline for each watched collection.
        const names = new Set((await loadFilters(ue)).filter(telegramFilter).map(f=>f.name.toLowerCase()));
        const before = await kvJson(ue,"telegram_init",[]);
        const ready = new Set(Array.isArray(before) ? before.filter(n=>names.has(n)) : []);
        const relevant = events.filter(ev=>names.has(ev.name.toLowerCase()));
        const live = relevant.filter(ev=>ready.has(ev.name.toLowerCase()));
        for (const ev of relevant) if (!ready.has(ev.name.toLowerCase())) await markSent(ue,sidOf(ev),now);
        for (const ev of relevant) ready.add(ev.name.toLowerCase());
        if (collection && names.has(collection.toLowerCase())) ready.add(collection.toLowerCase());
        if (JSON.stringify([...ready]) !== JSON.stringify(before)) await kvSetJson(ue,"telegram_init",[...ready]);
        if (live.length) {
          const out = await runWatch(ue, null, live, salesFor, now, u.uid);
          rep.sent += out.sent;
          if (out.error) rep.error = out.error;
        }
        continue;
      }
      const first = (await kvGet(ue, market + "_init", "0")) !== "1";
      const out = await runWatch(ue, null, events, salesFor, now, u.uid, { silent: first });
      rep.sent += out.sent;
      if (first) {      // baseline: everything listed right now counts as already seen, not as news
        for (const ev of events) await markSent(ue, sidOf(ev), now);
        await kvSet(ue, market + "_init", "1");
      }
      if (out.error) rep.error = out.error;
    }
    try { await flushWrites(senv); } catch (e) { rep.error = "Сохранение карточек: " + (e?.message ?? e); }
    rep.delivered = await drain(env, 30, now).catch(() => 0);
  } catch (e) {
    rep.error = e?.message ?? String(e);
  }
  if (rep.error) {
    meta.failures = (meta.failures ?? 0) + 1;
    meta.error = rep.error;
    if (market === "fragment" && meta.failures === 10) await notice(env, "fragment_error", `⚠️ Fragment недоступен уже ${meta.failures} проверок подряд: ${rep.error}`, now);
  } else {
    Object.assign(meta, { error: null, failures: 0, ok_at: now, listings: rep.listings, sent: rep.sent });
  }
  await kvSetJson(env, market, meta);
  return rep;
}
