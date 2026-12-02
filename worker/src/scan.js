// One monitoring cycle, run by the cron trigger every minute.
import { kvGet, kvSet, kvJson, kvSetJson, ensureSchema } from "./db.js";
import { Portals } from "./portals.js";
import { learn, run as runWatch, filters as loadFilters, sidOf, pausedUntil as watch_paused } from "./watch.js";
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
const LOCK_MS = 120e3;
const DAY = 86400e3;

async function addSales(env, sold) {
  let stmts = sold.map((s) => env.DB.prepare("INSERT OR IGNORE INTO sales VALUES (?,?,?,?,?,?,?,?)")
    .bind(`${s.id}|${s.at}|${s.price}`, s.id, s.name, s.model, s.backdrop, s.symbol, s.price, s.at));
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
}

// Recent sales of one collection and model (index name, model, at): only for lots that a discount filter is considering.
export const salesLoader = salesByModel;

async function notice(env, key, text, now) {
  const last = Number(await kvGet(env, "notice:" + key, "0"));
  if (now - last < NOTICE_COOLDOWN) return;
  try {
    await send(env, Number(env.OWNER_CHAT_ID), text);
    await kvSet(env, "notice:" + key, now);
  } catch (e) {
    if (!(e instanceof TgError)) throw e;
  }
}

async function prune(env, now) {
  if (now - Number(await kvGet(env, "pruned_at", "0")) < 6 * 3600e3) return;
  const cutoff = now - (HISTORY_DAYS + 1) * DAY;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sales WHERE at<?").bind(cutoff),
    env.DB.prepare("DELETE FROM sent WHERE at<?").bind(Math.floor(cutoff / 1000)),
  ]);
  const n = (await env.DB.prepare("SELECT count(*) AS n FROM sales").first()).n;     // once per 6 hours, shown in /status
  await kvSetJson(env, "sales_count", { n, at: now });
  const popular = (await env.DB.prepare("SELECT name FROM sales WHERE at>? GROUP BY name ORDER BY count(*) DESC LIMIT 8")
    .bind(now - 14 * DAY).all()).results.map((r) => r.name);                      // for the filter templates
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
    if (Object.keys(map).length) await kvSetJson(env, "floors", { at: now, map });
  } catch { /* cards simply omit the floor */ }
}

async function refreshCollections(env, now) {
  if (now - Number(await kvGet(env, "collections_at", "0")) < 6 * 3600e3) return;
  await kvSet(env, "collections_at", now);
  try {
    const res = await fetch("https://starprice.net/api/v1/gifts");
    const data = await res.json();
    const names = (data?.gifts ?? []).map((g) => g?.name).filter((n) => typeof n === "string" && n);
    await learn(env, names.map((name) => ({ name })));
    const { gram_rub: g, star_rub: s } = data?.rates ?? {};
    if (g > 0 && s > 0) await kvSetJson(env, "rates", { gram_rub: g, star_rub: s, at: now });
  } catch { /* the catalog also fills from market data */ }
}

export async function scan(env, now = Date.now(), portals = new Portals(env)) {
  const owner = Number(env.OWNER_CHAT_ID);
  if (!owner) return { skipped: "no owner" };
  await ensureSchema(env);
  const lock = Number(await kvGet(env, "scan_lock", "0"));
  if (now - lock < LOCK_MS) return { skipped: "busy" };
  await kvSet(env, "scan_lock", now);
  const meta = await kvJson(env, "cycle", {});
  const rep = { listings: 0, sent: 0, newSales: 0, error: null };
  try {
    const sold = await portals.purchases(2);
    await addSales(env, sold);
    rep.newSales = sold.length;
    const checkpoint = Number(await kvGet(env, "last_listing_at", "0"));
    const maxAge = 45 * 60e3;
    const since = Math.max(now - maxAge, checkpoint);
    const listings = await portals.listings(LISTING_PAGES, since);
    rep.listings = listings.length;
    await learn(env, [...listings, ...sold]);
    await remember(env, listings, now);
    if (!(await watch_paused(env, now))) await flushNight(env, portals, now, owner).catch(() => {});
    await refreshCollections(env, now);
    await refreshFloors(env, portals, now);
    const quietOrPaused = (await watch_paused(env, now)) || (await isQuiet(env, now));
    if ((await kvGet(env, "active", "1")) === "1" && !quietOrPaused) {   // alerts and the summary never disturb quiet hours or a pause
      await checkAlerts(env, now, owner).catch(() => {});
      await maybeDigest(env, portals, now, owner).catch(() => {});
    }
    const active = (await kvGet(env, "active", "1")) === "1";
    let failed = false;
    if (active) {
      const out = await runWatch(env, portals, listings, salesLoader(env, now), now, owner);
      rep.sent = out.sent;
      if (out.error) { rep.error = out.error; failed = true; }
    }
    const newest = Math.max(0, ...listings.filter((e) => e.at <= now).map((e) => e.at));
    if (!portals.truncated && !failed && newest >= since) await kvSet(env, "last_listing_at", newest);
    await prune(env, now);
  } catch (e) {
    rep.error = e?.message ?? String(e);
  } finally {
    await kvSet(env, "scan_lock", 0);
  }
  if (rep.error) {
    meta.failures = (meta.failures ?? 0) + 1;
    meta.error = rep.error;
    if (meta.failures >= FAILURES_BEFORE_NOTICE) {
      await notice(env, "scan_error", `⚠️ Мониторинг недоступен уже ${meta.failures} проверок подряд: ${rep.error}`, now);
    }
  } else {
    Object.assign(meta, { error: null, failures: 0, ok_at: now, listings: rep.listings, sent: rep.sent });
  }
  await kvSetJson(env, "cycle", meta);
  return rep;
}

// Fragment: separate invocation (own CPU budget), every second minute, only if a filter can match it.
export async function scanFragment(env, now = Date.now(), listFn = fragment.listings) {
  const owner = Number(env.OWNER_CHAT_ID);
  if (!owner) return { skipped: "no owner" };
  await ensureSchema(env);
  const items = await loadFilters(env);
  if (!items.some((f) => ["fragment", "any"].includes(f.market || "portals"))) return { skipped: "no fragment filters" };
  if ((await kvGet(env, "active", "1")) !== "1") return { skipped: "stopped" };
  const meta = await kvJson(env, "fragment", {});
  const rep = { listings: 0, sent: 0, error: null };
  try {
    const events = await listFn(now);
    rep.listings = events.length;
    await learn(env, events);
    const first = (await kvGet(env, "fragment_init", "0")) !== "1";
    const out = await runWatch(env, null, events, salesLoader(env, now), now, owner, { silent: first });
    rep.sent = out.sent;
    if (first) {      // baseline: everything listed right now counts as already seen, not as news
      const { markSent } = await import("./db.js");
      for (const ev of events) await markSent(env, sidOf(ev), now);
      await kvSet(env, "fragment_init", "1");
    }
    if (out.error) rep.error = out.error;
  } catch (e) {
    rep.error = e?.message ?? String(e);
  }
  if (rep.error) {
    meta.failures = (meta.failures ?? 0) + 1;
    meta.error = rep.error;
    if (meta.failures === 10) await notice(env, "fragment_error", `⚠️ Fragment недоступен уже ${meta.failures} проверок подряд: ${rep.error}`, now);
  } else {
    Object.assign(meta, { error: null, failures: 0, ok_at: now, listings: rep.listings, sent: rep.sent });
  }
  await kvSetJson(env, "fragment", meta);
  return rep;
}
