// Matching lots against filters and sending «🎯 Подарок найден» cards; the /example preview.
import { kvGet, kvJson, kvSet, kvSetJson, sentSet, markSent, uidOf } from "./db.js";
import { enqueue } from "./outbox.js";
import { evaluate } from "./valuation.js";
import { esc, send } from "./telegram.js";
import { Portals } from "./portals.js";
import { enrich as enrichFragment } from "./fragment.js";
import { cardKeyboard, cardText, teaserText, teaserKeyboard, context, deliver, linkTemplate, nftUrl } from "./card.js";
import { filters, catalogOf } from "./editor.js";
import { isQuiet, mutedSet, stash } from "./prefs.js";
import { logSent } from "./digest.js";
import { allowance, usableFilters } from "./plans.js";

export * from "./editor.js";
export { MARKETS, DEFAULT_LINK, validateTemplate, linkTemplate, lotUrl, stars, card, cardText, cardKeyboard } from "./card.js";

export const MAX_PER_CYCLE = 25;
export const HOURLY_CAP = 120;           // anti-flood: cards per person per hour (a broad filter must not bury the chat)
const TEASER_DAILY = 15, TEASER_ROUND = 3;     // FREE after the daily limit: preview messages per day and per delivery round
const MAX_ENRICH = 8;
const norm = (s) => String(s ?? "").trim().toLowerCase();

const marketOk = (ev, f) => (f.market || "portals") === "any" || (f.market || "portals") === ev.market;
const needsAttrs = (f) => Boolean(f.model || f.backdrop || f.symbol || f.discount);

// Name, market and price only: decides whether fetching a lot's attributes is worth a request.
export const telegramFilter = (f) => Boolean(f.name && !f.paused &&
  (f.market === "telegram" || (f.market === "any" && !f.discount && !f.max && !f.min)));

export function matchesBasic(ev, f) {
  if (f.paused || !marketOk(ev, f)) return false;
  if (ev.market === "telegram" && !telegramFilter(f)) return false;
  if (f.name && norm(ev.name) !== norm(f.name)) return false;
  if (f.min && ev.price < Number(f.min)) return false;
  if (f.fromNo || f.toNo || f.pattern) {
    const n = String(ev.number || "");
    if (!/^[1-9]\d*$/.test(n) || +n < +f.fromNo || +n > +f.toNo) return false;
    if (f.pattern === "mirror" && (n.length < 2 || n !== [...n].reverse().join(""))) return false;
    if (f.pattern === "same" && !/^(\d)\1+$/.test(n)) return false;
  }
  return !(f.max && ev.price > Number(f.max));
}

export function matches(ev, f, sales, now, margin = 10) {
  if (!matchesBasic(ev, f)) return false;
  for (const field of ["model", "backdrop", "symbol"]) {
    if (f[field] && norm(ev[field]) !== norm(f[field])) return false;
  }
  if (ev.market === "telegram" && f.discount) {
    const pct = Number(f.discount);
    return Number.isInteger(pct) && pct >= 1 && pct <= 99 && Number.isSafeInteger(ev.otherFloor)
      && ev.otherFloor > 0 && ev.price * 100 <= ev.otherFloor * (100 - pct);
  }
  // The discount is measured against recent Portals sales (Portals and Fragment price in the same coin).
  if (f.discount && !(sales && evaluate(ev, sales, Number(f.discount), now, margin))) return false;
  return true;
}

// Paused by the owner (⏸ Пауза) until a moment in time.
export async function pausedUntil(env, now = Date.now()) {
  const until = Number(await kvGet(env, "pause_until", "0"));
  return until > now ? until : 0;
}

export const sidOf = (ev) => `watch:${ev.market}:${ev.id}:${+ev.price}`;

// salesFor: (collection name) → recent sales of that collection, loaded only when a discount filter needs them.
export async function run(env, portals, listings, salesFor, now, chat, { maxAgeMin = 45, enrich = enrichFragment, silent = false } = {}) {
  const allow = await allowance(env, now);          // everyone keeps full access until the owner switches the FREE limits on
  const items = allow.enforced ? usableFilters(await filters(env), allow.limits) : await filters(env);
  if (!items.some((f) => !f.paused) || !chat) return { sent: 0, error: null };
  const maxAge = maxAgeMin * 60e3;
  const loader = typeof salesFor === "function" ? salesFor : async () => salesFor;
  const memo = new Map();
  const salesOf = async (name, model) => {
    const key = `${name}|${model}`;
    if (!memo.has(key)) memo.set(key, await loader(name, model));
    return memo.get(key);
  };
  // Only lots that pass the cheap checks touch the database, and in one query.
  const muted = await mutedSet(env);
  const hits = [...listings].sort((a, b) => a.at - b.at)
    .filter((ev) => now - ev.at <= maxAge && ev.at <= now + 5 * 60e3 && !muted.has(ev.name.toLowerCase()))
    .map((ev) => ({ ev, sid: sidOf(ev), basic: items.filter((f) => matchesBasic(ev, f)) }))
    .filter((x) => x.basic.length);
  const already = hits.length ? await sentSet(env, hits.map((x) => x.sid)) : new Set();
  const found = new Map();
  let budget = MAX_ENRICH;
  for (const { ev, sid, basic } of hits) {
    if (found.has(sid) || already.has(sid)) continue;
    if (ev.market === "fragment" && !ev.enriched && basic.some(needsAttrs) && budget > 0) {
      budget--;
      await enrich(ev);
    }
    const sales = ev.market !== "telegram" && basic.some((f) => f.discount) && ev.model ? await salesOf(ev.name, ev.model) : null;   // no model → no estimate
    if (items.some((f) => matches(ev, f, sales, now))) found.set(sid, ev);
  }
  let pending = [...found].slice(0, MAX_PER_CYCLE);
  if (!pending.length) return { sent: 0, error: null };
  if (silent || (await pausedUntil(env, now))) {   // baseline pass or pause: remember, announce nothing
    for (const [sid] of pending) await markSent(env, sid, now);
    return { sent: 0, error: null };
  }
  if (await isQuiet(env, now)) {                    // quiet hours: keep them for the morning summary
    await stash(env, pending.map(([, e]) => e));
    for (const [sid] of pending) await markSent(env, sid, now);
    return { sent: 0, error: null };
  }
  const hour = (await kvJson(env, "sent_log", [])).filter((t) => now - t < 3600e3).length;
  if (hour >= HOURLY_CAP) {                          // too many cards this hour: skip these, tell the person once an hour
    for (const [sid] of pending) await markSent(env, sid, now);
    if (now - Number(await kvGet(env, "cap_notice", "0")) > 3600e3) {
      await kvSet(env, "cap_notice", String(now));
      await enqueue(env, uidOf(env), { text: `⚠️ За последний час пришло уже ${hour} карточек, поэтому новые лоты пока пропускаю, чтобы не завалить чат. Уточните фильтры (цена, скидка, модель) или поставьте паузу: ⚙️ Настройки.` }, now);
    }
    return { sent: 0, error: null };
  }
  const dayKey = Math.floor((now + 6 * 3600e3) / 86400e3);
  const dayCnt = allow.enforced ? await kvJson(env, "day_cnt", {}) : {};
  let teaser = false;
  if (allow.enforced) {
    if (now - Number(await kvGet(env, "last_card", "0")) < allow.limits.intervalMin * 60e3) return { sent: 0, error: null };   // FREE: one delivery round per interval; the lots wait
    const used = dayCnt.d === dayKey ? Number(dayCnt.n) || 0 : 0;
    const tUsed = dayCnt.d === dayKey ? Number(dayCnt.t) || 0 : 0;
    const left = allow.limits.dailyCards - used;
    if (left <= 0) {                                  // over the limit: teasers (collection, model, backdrop, pattern), a few a day
      const room = Math.min(TEASER_ROUND, TEASER_DAILY - tUsed);
      for (const [sid] of pending.slice(Math.max(room, 0))) await markSent(env, sid, now);
      if (Number(await kvGet(env, "limit_notice", "0")) !== dayKey) {
        await kvSet(env, "limit_notice", String(dayKey));
        await enqueue(env, uidOf(env), { text: `ℹ️ Дневной лимит тарифа FREE (${allow.limits.dailyCards} уведомлений) исчерпан. Дальше присылаю краткие превью (до ${TEASER_DAILY} в сутки): видно коллекцию, модель, фон и узор, а цена, маркет и ссылка скрыты. PREMIUM открывает всё: /premium` }, now);
      }
      if (room <= 0) return { sent: 0, error: null };
      pending = pending.slice(0, room);
      teaser = true;
    } else pending = pending.slice(0, left);
  }
  const verified = new Map();
  const portalsLots = pending.map(([, e]) => e).filter((e) => e.market === "portals");
  try {
    if (portalsLots.length) for (const [k, v] of await portals.verify(portalsLots)) verified.set(k, v);
  } catch (e) {
    return { sent: 0, error: `Проверка лотов для фильтров: ${e.message}` };
  }
  for (const [, e] of pending) if (e.market !== "portals") verified.set(`${e.id}|${e.price}`, true);   // read live from the page
  let sent = 0;
  let error = null;
  const template = await linkTemplate(env);
  for (const [sid, ev] of pending) {
    if (!verified.get(`${ev.id}|${ev.price}`)) continue;
    if (teaser) { await enqueue(env, chat, { text: teaserText(ev), keyboard: teaserKeyboard(), preview: nftUrl(ev) }, now, 0); await markSent(env, sid, now); sent++; continue; }
    const sales = ev.market !== "telegram" && ev.model ? await salesOf(ev.name, ev.model) : [];       // the same rows the discount filter used: no second read
    const text = cardText(ev, { ...await context(env, ev, now, sales), premium: allow.premium });
    await enqueue(env, chat, { text, keyboard: cardKeyboard(ev, template), preview: nftUrl(ev) }, now, allow.premium ? 1 : 0);
    await markSent(env, sid, now);
    sent++;
  }
  if (sent && allow.enforced) {
    await kvSet(env, "last_card", String(now));
    const same = dayCnt.d === dayKey;
    await kvSetJson(env, "day_cnt", { d: dayKey, n: (same ? Number(dayCnt.n) || 0 : 0) + (teaser ? 0 : sent), t: (same ? Number(dayCnt.t) || 0 : 0) + (teaser ? sent : 0) });
  }
  if (sent) await logSent(env, now, sent).catch(() => {});                 // one write per person, not one per card
  return { sent, error };
}

// --- example notification ------------------------------------------------------------
const EXAMPLE_PAGES = 5;

// Sends a sample card for `name`: the newest real listing if one is in the latest feed,
// otherwise a card built from the latest recorded sale. Marked as an example; nothing is stored as "sent".
export async function example(env, name, chat, portals = new Portals(env), now = Date.now()) {
  const want = norm(name);
  let ev = null;
  let note = "";
  try {
    const recent = await portals.listings(EXAMPLE_PAGES, null);
    ev = recent.filter((e) => norm(e.name) === want).sort((a, b) => b.at - a.at)[0] ?? null;
    if (ev) note = "🧪 <i>Пример уведомления — это реальный лот на Portals прямо сейчас.</i>";
  } catch { /* fall back to the recorded sales below */ }
  if (!ev) {
    const canonical = (catalogOf(env).collections ?? []).find((c) => norm(c) === want) ?? name;   // exact name → index lookup
    const row = await env.DB.prepare(
      "SELECT gift_id,name,model,backdrop,symbol,price,at FROM sales WHERE name=? ORDER BY at DESC LIMIT 1").bind(canonical).first();
    if (row) {
      ev = { market: "portals", id: row.gift_id, name: row.name, model: row.model, backdrop: row.backdrop, symbol: row.symbol,
             price: row.price, at: row.at, type: "listing", number: "", photo: null, link: null };
      const more = await portals.details?.(row.gift_id);        // fills in the photo and number, if Portals still has them
      if (more) Object.assign(ev, { photo: more.photo ?? null, number: more.number ?? "" });
      note = "🧪 <i>Пример уведомления. Свободных лотов этой коллекции сейчас не видно, поэтому цена и характеристики — по последней продаже.</i>";
    }
  }
  if (!ev) {
    await send(env, chat, `🧪 По «${esc(name)}» нет данных: такой коллекции не видно ни среди лотов, ни среди продаж. ` +
      "Проверьте название кнопкой «🎁 НФТ» в фильтрах.");
    return null;
  }
  const text = note + "\n\n" + cardText(ev, await context(env, ev, now));
  await deliver(env, chat, ev, { text, keyboard: cardKeyboard(ev, await linkTemplate(env)) });
  return ev;
}

// Which collection to show: the one in the command, else the first filter with a name, else a popular default.
export async function exampleName(env, requested) {
  if (requested) return requested.slice(0, 64);
  return (await filters(env)).find((f) => f.name)?.name ?? "Plush Pepe";
}

// Kept for older callers: the filters list screen.
export { listScreen as menu } from "./editor.js";
