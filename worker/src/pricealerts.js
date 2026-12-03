// Price alerts: "tell me when the cheapest lot of a collection gets below (or above) X".
// Uses the collection floors the scan refreshes every 15 minutes; fires once, re-arms when the price leaves the zone.
import { allowance } from "./plans.js";
import { kvSet, kvJson, kvSetJson } from "./db.js";
import { esc } from "./telegram.js";
import { enqueue } from "./outbox.js";
import { fmt, linkTemplate, lotUrl, shortName } from "./card.js";
import { catalogOf } from "./editor.js";

const KEY = "price_alerts";
export const MAX_ALERTS = 20;
const AWAIT_TTL = 10 * 60e3;
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");
const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export const alertsOf = (env) => kvJson(env, KEY, []).then((v) => (Array.isArray(v) ? v : []));
const saveAlerts = (env, items) => kvSetJson(env, KEY, items);

// "Plush Pepe 6000" · "Plush Pepe ниже 6000" · "Plush Pepe выше 8000" → { name, price, dir } or { error }
export async function parseAlert(env, text) {
  let t = String(text ?? "").trim().slice(0, 120);
  const up = /(^|\s)(выше|above|more|>)(\s|$)/i.test(t) || /^[^<]*>\s*[\d.,]+\s*$/.test(t);
  t = t.replace(/(^|\s)(ниже|выше|below|above|less|more|до|от|<|>)(?=\s|$)/gi, " ").replace(/\s+/g, " ").trim();
  const m = t.match(/^(.*?)\s*([\d]+(?:[.,]\d+)?)\s*(?:gram|грам)?$/i);
  if (!m || !m[1]) return { error: "Напишите название коллекции и цену, например: Plush Pepe 6000" };
  if (/[-−–]\s*$/.test(m[1])) return { error: "Цена должна быть положительным числом." };
  const price = Number(m[2].replace(",", "."));
  if (!(price > 0) || price > 1e7) return { error: "Цена должна быть положительным числом." };
  const want = norm(m[1]);
  const names = catalogOf(env).collections ?? [];
  let hits = names.filter((n) => norm(n) === want);
  if (!hits.length) hits = names.filter((n) => shortName(n) === shortName(want));
  if (!hits.length) hits = names.filter((n) => norm(n).startsWith(want));
  if (!hits.length) hits = names.filter((n) => norm(n).includes(want));
  if (hits.length !== 1) {
    return { error: hits.length ? `Под «${esc(m[1])}» подходит несколько: ${hits.slice(0, 5).map(esc).join(", ")}. Напишите точнее.`
                               : `Не нашёл коллекцию «${esc(m[1])}». Названия как на Portals, например Plush Pepe.` };
  }
  return { name: hits[0], price, dir: up ? "above" : "below" };
}

export const describe = (a) => `<b>${esc(a.name)}</b>: мин. цена ${a.dir === "above" ? "выше" : "ниже"} <b>${fmt(a.price)} GRAM</b>`;

export async function addAlert(env, text) {
  const a = await allowance(env);
  if (a.enforced && !a.limits.priceAlerts) return { ok: false, text: "🔒 Персональные ценовые уведомления доступны в PREMIUM: /premium" };
  const p = await parseAlert(env, text);
  if (p.error) return { ok: false, text: "⚠️ " + p.error };
  const items = await alertsOf(env);
  if (items.length >= MAX_ALERTS) return { ok: false, text: `Алертов уже ${MAX_ALERTS}: удалите лишние.` };
  if (items.some((a) => a.name === p.name && a.dir === p.dir && a.price === p.price)) return { ok: false, text: "Такой алерт уже есть." };
  const floors = (await kvJson(env, "floors", null))?.map ?? {};
  const now = floors[shortName(p.name)];
  const hit = now > 0 && (p.dir === "above" ? now >= p.price : now <= p.price);
  // If the condition already holds, wait until the price leaves the zone and comes back: no instant "alert".
  items.push({ id: rand(), name: p.name, price: p.price, dir: p.dir, armed: !hit });
  await saveAlerts(env, items);
  const cur = now > 0 ? ` Сейчас минимальная цена: ${fmt(now)} GRAM.` : "";
  return { ok: true, text: `✅ Алерт создан: ${describe(p)}.${cur}${hit ? "\nУсловие уже выполнено, поэтому напишу, когда цена выйдет из этой зоны и вернётся в неё." : ""}` };
}

export async function alertsScreen(env, notice = "") {
  const items = await alertsOf(env);
  const floors = (await kvJson(env, "floors", null))?.map ?? {};
  const lines = [...(notice ? [notice, ""] : []), "🔔 <b>Алерты на цену</b>", ""];
  if (!items.length) lines.push("Бот напишет, когда минимальная цена коллекции станет ниже или выше нужной вам.", "",
    "Нажмите «➕ Новый алерт» и напишите, например: <code>Plush Pepe 6000</code> (ниже) или <code>Plush Pepe выше 8000</code>.");
  items.forEach((a, i) => {
    const now = floors[shortName(a.name)];
    lines.push(`${i + 1}. ${describe(a)}${now > 0 ? ` · сейчас ${fmt(now)}` : ""}${a.armed === false ? " · <i>сработал</i>" : ""}`);
  });
  const kb = items.map((a, i) => [{ text: `🗑 Убрать ${i + 1}`, callback_data: "pa:del:" + a.id }]);
  kb.unshift([{ text: "➕ Новый алерт", callback_data: "pa:new" }]);
  kb.push([{ text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

export async function onAlertAction(env, data) {
  const [, action, id] = data.split(":");
  if (action === "new") {
    await kvSetJson(env, "await", { type: "alert", at: Date.now() });
    return ["✍️ Напишите коллекцию и цену, например:\n<code>Plush Pepe 6000</code> — когда станет ниже 6000\n<code>Plush Pepe выше 8000</code> — когда станет выше 8000",
      [[{ text: "⬅️ Алерты", callback_data: "pa:menu" }]]];
  }
  if (action === "del") {
    const items = await alertsOf(env);
    const left = items.filter((a) => a.id !== id);
    await saveAlerts(env, left);
    return alertsScreen(env, left.length < items.length ? "🗑 Алерт убран." : "");
  }
  return alertsScreen(env);
}

// Typed text after "➕ Новый алерт". Returns a screen, or null if no alert text was awaited.
export async function onAlertText(env, text, now = Date.now()) {
  const waiting = await kvJson(env, "await", null);
  if (waiting?.type !== "alert" || now - Number(waiting.at ?? 0) > AWAIT_TTL) return null;
  const res = await addAlert(env, text);
  if (res.ok) await kvSet(env, "await", "null");           // on a mistake keep waiting for a corrected line
  const [screenText, kb] = await alertsScreen(env, res.text);
  return [screenText, kb];
}

// Called by the scan after the floors refresh (skipped during pause and quiet hours). Returns how many alerts fired.
export async function checkAlerts(env, now, chat) {
  const allow = await allowance(env, now);
  if (allow.enforced && !allow.limits.priceAlerts) return 0;              // FREE has no personal price alerts (saved ones stay, silent)
  const items = await alertsOf(env);
  if (!items.length) return 0;
  const floors = (await kvJson(env, "floors", null))?.map;
  if (!floors) return 0;
  const recent = await kvJson(env, "recent", []);
  const template = await linkTemplate(env);
  let fired = 0, changed = false;
  for (const a of items) {
    const now_ = floors[shortName(a.name)];
    if (!(now_ > 0)) continue;
    const hit = a.dir === "above" ? now_ >= a.price : now_ <= a.price;
    if (hit && a.armed !== false) {
      const cheapest = recent.filter((t) => t[1] === a.name).sort((x, y) => x[5] - y[5])[0];
      const lot = cheapest && cheapest[5] <= now_ * 1.05
        ? { market: "portals", id: cheapest[0], name: cheapest[1], link: null } : null;
      await enqueue(env, chat, {
        text: `🔔 <b>Алерт на цену</b>\n\n<b>${esc(a.name)}</b>: минимальная цена <b>${fmt(now_)} GRAM</b>\n` +
          `Ваш порог: ${a.dir === "above" ? "выше" : "ниже"} ${fmt(a.price)} GRAM.`,
        keyboard: [[{ text: lot ? "Открыть самый дешёвый лот ↗" : "Открыть Portals ↗", url: lot ? lotUrl(lot, template) : "https://t.me/portals" }],
           [{ text: "🗑 Убрать алерт", callback_data: "pa:del:" + a.id }, { text: "🔔 Алерты", callback_data: "pa:menu" }]] }, now, allow.premium ? 1 : 0);
      a.armed = false; changed = true; fired++;
    } else if (!hit && a.armed === false) {
      a.armed = true; changed = true;
    }
  }
  if (changed) await saveAlerts(env, items);
  return fired;
}
