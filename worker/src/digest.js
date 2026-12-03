// Daily summary: what the bot sent, what the market did, price movers and the best deals now.
import { since as salesSince } from "./salesparts.js";
import { kvGet, kvSet, kvJson, kvSetJson } from "./db.js";
import { esc } from "./telegram.js";
import { enqueue } from "./outbox.js";
import { fmt, linkTemplate, lotUrl, shortName } from "./card.js";
import { computeDeals } from "./deals.js";
import { isQuiet, mutedSet, tzOffset } from "./prefs.js";

const DAY = 86400e3;
const HOURS = [8, 9, 12, 20];
const two = (n) => String(n).padStart(2, "0");

export const digestCfg = async (env) => {
  const c = await kvJson(env, "digest", null);
  return { on: c ? c.on !== false : true, hour: Number.isInteger(c?.hour) && c.hour >= 0 && c.hour < 24 ? c.hour : 9 };   // default: on, 09:00
};
const saveCfg = (env, cfg) => kvSetJson(env, "digest", cfg);

// Delivery log for the "alerts sent" line: timestamps of the last 48 hours.
export async function logSent(env, now, count = 1) {
  const log = (await kvJson(env, "sent_log", [])).filter((t) => now - t < 2 * DAY);
  for (let i = 0; i < count; i++) log.push(now);
  await kvSetJson(env, "sent_log", log.slice(-500));
}

const movers = (cur, prev) => {
  const rows = [];
  for (const [k, v] of Object.entries(cur ?? {})) {
    const p = prev?.[k];
    if (p > 0 && v > 0 && Math.abs(v - p) / p >= 0.05) rows.push({ key: k, v, p, pct: ((v - p) / p) * 100 });
  }
  return rows;
};

// The market part is the same for everyone: computed once, reused for 30 minutes by every user's summary.
async function digestBase(env, portals, now) {
  const cached = await kvJson(env, "digest_base", null);
  if (cached?.at && now - cached.at < 30 * 60e3) return cached;
  const since = now - DAY;
  const from = await salesSince(env, since);
  const total = (await env.DB.prepare(`SELECT count(*) AS n FROM ${from} WHERE at>?`).bind(since).first()).n;
  const top = (await env.DB.prepare(`SELECT name, count(*) AS c, min(price) AS lo FROM ${from} WHERE at>? GROUP BY name ORDER BY c DESC LIMIT 5`)
    .bind(since).all()).results;
  const floors = await kvJson(env, "floors", null);
  const prev = await kvJson(env, "floors_prev", null);
  const { catalogOf } = await import("./editor.js");
  const names = new Map((catalogOf(env).collections ?? []).map((n) => [shortName(n), n]));
  for (const r of top) names.set(shortName(r.name), r.name);
  const mv = prev?.map && floors?.map ? movers(floors.map, prev.map) : [];
  const pick = (rows) => rows.slice(0, 3).map((r) => ({ name: names.get(r.key) ?? r.key, pct: r.pct, v: r.v }));
  const drops = pick(mv.filter((r) => r.pct < 0).sort((a, b) => a.pct - b.pct));
  const rises = pick(mv.filter((r) => r.pct > 0).sort((a, b) => b.pct - a.pct));
  // The comparison baseline is refreshed about once a day, whoever asks first.
  if (floors?.map && (!prev?.at || now - prev.at >= 20 * 3600e3)) await kvSetJson(env, "floors_prev", { at: now, map: floors.map });
  let deals = [];
  try { deals = (await computeDeals(env, now, { portals })).rows; } catch { /* the rest is still useful */ }
  const base = { at: now, total, top, drops, rises, deals };
  await kvSetJson(env, "digest_base", base);
  return base;
}

export async function buildDigest(env, portals, now) {
  const base = await digestBase(env, portals, now);
  const sentN = (await kvJson(env, "sent_log", [])).filter((t) => now - t < DAY).length;
  const muted = await mutedSet(env);
  const best = base.deals.filter((r) => !muted.has(r.ev.name.toLowerCase())).slice(0, 3);
  const date = new Date(now + (await tzOffset(env)) * 3600e3);
  const lines = [`📰 <b>Сводка за сутки</b> · ${two(date.getUTCDate())}.${two(date.getUTCMonth() + 1)}`, "",
    `🔔 Уведомлений по вашим фильтрам: <b>${sentN}</b>`,
    `📈 Продаж на Portals за 24 часа: <b>${base.total}</b>`];
  if (base.top.length) {
    lines.push("", "<b>Самые активные коллекции</b>");
    base.top.forEach((r, i) => lines.push(`${i + 1}. ${esc(r.name)} — ${r.c} прод., от ${fmt(r.lo)} GRAM`));
  }
  if (base.drops.length || base.rises.length) {
    lines.push("", "<b>Минимальные цены за сутки</b>");
    for (const r of base.drops) lines.push(`▼ ${esc(r.name)} −${Math.abs(Math.round(r.pct))}% → ${fmt(r.v)} GRAM`);
    for (const r of base.rises) lines.push(`▲ ${esc(r.name)} +${Math.round(r.pct)}% → ${fmt(r.v)} GRAM`);
  }
  if (best.length) {
    lines.push("", "<b>🔥 Лучшие предложения сейчас</b>");
    best.forEach((r, i) => lines.push(`${i + 1}. ${esc(r.ev.name)}${r.ev.number ? ` #${esc(r.ev.number)}` : ""} · −${Math.round(r.discount)}% · ${fmt(r.ev.price)} GRAM`));
  }
  const template = await linkTemplate(env);
  const kb = best.map((r, i) => [{ text: `${i + 1} · ${r.ev.name}${r.ev.number ? " #" + r.ev.number : ""} · −${Math.round(r.discount)}%`.slice(0, 50), url: lotUrl(r.ev, template) }]);
  kb.push([{ text: "🔥 Все предложения", callback_data: "m:deals" }, { text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

// Once a day, at the chosen local hour (or later the same day, before 23:00); never during quiet hours or a pause.
export async function maybeDigest(env, portals, now, chat, { paused = false } = {}) {
  const cfg = await digestCfg(env);
  if (!cfg.on || paused || (await isQuiet(env, now))) return false;
  const local = new Date(now + (await tzOffset(env)) * 3600e3);
  const day = local.toISOString().slice(0, 10);
  if (local.getUTCHours() < cfg.hour || local.getUTCHours() >= 23) return false;
  if ((await kvGet(env, "digest_day", "")) === day) return false;
  const [text, kb] = await buildDigest(env, portals, now);
  await enqueue(env, chat, { text, keyboard: kb }, now);
  await kvSet(env, "digest_day", day);
  return true;
}

export async function digestScreen(env, notice = "") {
  const cfg = await digestCfg(env);
  const lines = [...(notice ? [notice, ""] : []), "📰 <b>Ежедневная сводка</b>", "",
    `Сейчас: <b>${cfg.on ? `включена, ${two(cfg.hour)}:00` : "выключена"}</b>`, "",
    "Раз в сутки бот присылает одно сообщение: сколько уведомлений вы получили, какие коллекции продавались активнее всего, у каких заметно изменилась минимальная цена и три лучших предложения прямо сейчас.", "",
    "Время считается по вашему часовому поясу (его можно поправить в «🌙 Тихие часы»)."];
  const kb = [HOURS.map((h) => ({ text: (cfg.on && cfg.hour === h ? "✅ " : "") + `${two(h)}:00`, callback_data: "g:hour:" + h })),
    [{ text: cfg.on ? "🔕 Выключить сводку" : "🔔 Включить сводку", callback_data: cfg.on ? "g:off" : "g:on" }],
    [{ text: "📰 Прислать сейчас", callback_data: "g:now" }],
    [{ text: "⬅️ Настройки", callback_data: "m:settings" }, { text: "🏠 Меню", callback_data: "m:home" }]];
  return [lines.join("\n"), kb];
}

export async function onDigestAction(env, data) {
  const [, action, arg] = data.split(":");
  const cfg = await digestCfg(env);
  if (action === "hour" && HOURS.includes(Number(arg))) {
    await saveCfg(env, { on: true, hour: Number(arg) });
    return digestScreen(env, `📰 Сводка каждый день в ${two(Number(arg))}:00.`);
  }
  if (action === "off") { await saveCfg(env, { ...cfg, on: false }); return digestScreen(env, "🔕 Сводка выключена."); }
  if (action === "on") { await saveCfg(env, { ...cfg, on: true }); return digestScreen(env, "🔔 Сводка включена."); }
  return digestScreen(env);
}
