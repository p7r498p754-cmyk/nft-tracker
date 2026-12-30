// Owner preferences: hidden collections, quiet hours (with a morning summary) and the actions of the buttons under a card.
import { kvGet, kvSet, kvJson, kvSetJson } from "./db.js";
import { esc } from "./telegram.js";
import { enqueue } from "./outbox.js";
import { fmt, grouped, lotUrl, linkTemplate, shortName, stars } from "./card.js";
import { catalogOf, filters, saveFilters, describe, MAX_FILTERS } from "./editor.js";

const NIGHT_MAX = 60;
const NIGHT_SHOWN = 8;
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");
const two = (n) => String(n).padStart(2, "0");

// ---- hidden collections -------------------------------------------------------------------------
export const mutedList = (env) => kvJson(env, "muted", []).then((v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []));
export const slugOf = (name) => shortName(name).slice(0, 50);

// slug (from a button) → the collection's real name: bundled catalog first, then names learned from the market.
export async function resolveCollection(env, slug) {
  const known = (catalogOf(env).collections ?? []).find((n) => slugOf(n) === slug);
  if (known) return known;
  const learned = (await env.DB.prepare("SELECT value FROM catalog WHERE kind='nft' AND collection=''").all()).results;
  return learned.map((r) => r.value).find((n) => slugOf(n) === slug) ?? null;
}

export async function mutedSet(env) {
  return new Set((await mutedList(env)).map((n) => n.toLowerCase()));
}

// The buttons under a card. Returns the toast text shown to the owner (the card itself stays untouched).
export async function cardAction(env, data) {
  const [, kind, slug = ""] = data.split(":");
  const name = await resolveCollection(env, slug);
  if (!name) return "Не нашёл такую коллекцию.";
  const muted = await mutedList(env);
  if (kind === "m") {
    if (!muted.some((n) => n.toLowerCase() === name.toLowerCase())) await kvSetJson(env, "muted", [...muted, name]);
    return `🔕 ${name} скрыта: уведомлений и предложений по ней не будет. Вернуть: ⚙️ Настройки → Скрытые коллекции.`;
  }
  if (kind === "w") {
    if (muted.some((n) => n.toLowerCase() === name.toLowerCase())) {
      await kvSetJson(env, "muted", muted.filter((n) => n.toLowerCase() !== name.toLowerCase()));
    }
    const items = await filters(env);
    const plain = (f) => (f.name ?? "").toLowerCase() === name.toLowerCase() && !f.model && !f.backdrop && !f.symbol && !f.discount && !f.max;
    if (items.some(plain)) return `Уже слежу за коллекцией ${name}.`;
    if (items.length >= MAX_FILTERS) return `Фильтров уже ${MAX_FILTERS}: удалите лишние в «🎯 Мои фильтры».`;
    items.push({ id: rand(), name });
    await saveFilters(env, items);
    return `✅ Слежу за ${name}. Изменить условия: «🎯 Мои фильтры» → ✏️.`;
  }
  return "";
}

export async function mutedScreen(env, notice = "") {
  const muted = await mutedList(env);
  const lines = [...(notice ? [notice, ""] : []), "🙈 <b>Скрытые коллекции</b>", ""];
  if (!muted.length) lines.push("Пока нет. Скрыть коллекцию можно кнопкой «🔕 Скрыть» под любой карточкой.");
  else lines.push("Уведомлений и предложений по этим коллекциям не будет:", ...muted.map((n, i) => `${i + 1}. ${esc(n)}`));
  const kb = muted.map((n, i) => [{ text: `🔔 Показывать ${n}`.slice(0, 40), callback_data: "x:un:" + slugOf(n) }]);
  kb.push([{ text: "⬅️ Настройки", callback_data: "m:settings" }, { text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

export async function onMutedAction(env, data) {
  const [, action, slug = ""] = data.split(":");
  if (action === "un") {
    const muted = await mutedList(env);
    const left = muted.filter((n) => slugOf(n) !== slug);
    await kvSetJson(env, "muted", left);
    return mutedScreen(env, left.length < muted.length ? "🔔 Коллекция снова показывается." : "");
  }
  return mutedScreen(env);
}

// ---- quiet hours --------------------------------------------------------------------------------
export const tzOffset = async (env) => {
  const raw = await kvGet(env, "tz", null);
  const v = raw === null || raw === "" ? NaN : Number(raw);       // not set (Number("") would be 0) → default
  return Number.isInteger(v) && v >= -12 && v <= 14 ? v : 6;       // the owner's zone is UTC+6; changeable in the quiet-hours screen
};
export const quietOf = async (env) => {
  const q = await kvJson(env, "quiet", null);
  return q && Number.isInteger(q.from) && Number.isInteger(q.to) && q.from !== q.to ? q : null;
};

export async function isQuiet(env, now) {
  const q = await quietOf(env);
  if (!q) return false;
  const hour = (((now / 3600e3 + (await tzOffset(env))) % 24) + 24) % 24;
  return q.from < q.to ? hour >= q.from && hour < q.to : hour >= q.from || hour < q.to;
}

export const label = (q, tz) => (q ? `${two(q.from)}:00–${two(q.to)}:00 (UTC${tz >= 0 ? "+" : "−"}${Math.abs(tz)})` : "выключены");

const PRESETS = [[23, 7], [0, 8], [1, 9], [22, 6]];

export async function quietScreen(env, now, notice = "") {
  const q = await quietOf(env);
  const tz = await tzOffset(env);
  const local = new Date(now + tz * 3600e3);
  const lines = [...(notice ? [notice, ""] : []), "🌙 <b>Тихие часы</b>", "",
    `Сейчас: <b>${label(q, tz)}</b>`,
    `Ваше время по настройке: <b>${two(local.getUTCHours())}:${two(local.getUTCMinutes())}</b> (UTC${tz >= 0 ? "+" : "−"}${Math.abs(tz)})`, "",
    "В тихие часы уведомления не приходят. Когда они закончатся, бот пришлёт одну сводку: что подошло под фильтры за это время и ещё продаётся.", "",
    "Если время выше не совпадает с вашим, поправьте часовой пояс кнопками ниже. Свои часы: <code>/quiet 22-7</code>."];
  const kb = [PRESETS.slice(0, 2), PRESETS.slice(2)].map((row) => row.map(([f, t]) => ({
    text: (q && q.from === f && q.to === t ? "✅ " : "") + `${two(f)}–${two(t)}`, callback_data: `q:set:${f}:${t}` })));
  kb.push([{ text: q ? "☀️ Выключить тихие часы" : "✅ Тихие часы выключены", callback_data: "q:off" }],
    [{ text: "🕒 −1 час", callback_data: "q:tz:-1" }, { text: `UTC${tz >= 0 ? "+" : "−"}${Math.abs(tz)}`, callback_data: "q:menu" }, { text: "🕒 +1 час", callback_data: "q:tz:1" }],
    [{ text: "⬅️ Настройки", callback_data: "m:settings" }, { text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

export async function onQuietAction(env, data, now) {
  const p = data.split(":");
  if (p[1] === "set" && /^\d+$/.test(p[2] ?? "") && /^\d+$/.test(p[3] ?? "")) {
    const from = Number(p[2]), to = Number(p[3]);
    if (from < 24 && to < 24 && from !== to) {
      await kvSetJson(env, "quiet", { from, to });
      return quietScreen(env, now, `🌙 Тихие часы: ${label({ from, to }, await tzOffset(env))}`);
    }
  }
  if (p[1] === "off") {
    await kvSet(env, "quiet", "null");
    return quietScreen(env, now, "☀️ Тихие часы выключены.");
  }
  if (p[1] === "tz" && (p[2] === "1" || p[2] === "-1")) {
    const tz = Math.min(14, Math.max(-12, (await tzOffset(env)) + Number(p[2])));
    await kvSet(env, "tz", String(tz));
    return quietScreen(env, now);
  }
  return quietScreen(env, now);
}

// /quiet 22-7 · /quiet off · /quiet
export async function quietCommand(env, arg, now) {
  const m = arg.trim().match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2})$/);
  if (m) {
    const from = Number(m[1]), to = Number(m[2]);
    if (from > 23 || to > 23 || from === to) return quietScreen(env, now, "⚠️ Часы от 0 до 23, начало и конец разные. Например: /quiet 22-7");
    await kvSetJson(env, "quiet", { from, to });
    return quietScreen(env, now, `🌙 Тихие часы: ${label({ from, to }, await tzOffset(env))}`);
  }
  if (/^(off|выкл)/i.test(arg.trim())) return onQuietAction(env, "q:off", now);
  return quietScreen(env, now);
}

// ---- night stash and the morning summary ----------------------------------------------------------
const packNight = (e) => [e.market, e.id, e.name, e.model, e.backdrop, e.symbol, e.price, e.at, e.number ?? "", e.link ?? "", e.otherFloor ?? null];
const unpackNight = (t) => ({ market: t[0], id: t[1], name: t[2], model: t[3], backdrop: t[4], symbol: t[5], price: t[6], at: t[7],
                              number: t[8], link: t[9] || null, otherFloor:t[10], type: "listing" });

export async function stash(env, events) {
  const saved = await kvJson(env, "night", []);
  const seen = new Set();
  const merged = [...(Array.isArray(saved) ? saved : []), ...events.map(packNight)]
    .filter((t) => { const k = `${t[0]}|${t[1]}|${t[6]}`; return seen.has(k) ? false : (seen.add(k), true); })
    .slice(-NIGHT_MAX);
  await kvSetJson(env, "night", merged);
}

// After the quiet hours: one message with what matched meanwhile and is still for sale.
export async function flushNight(env, portals, now, chat) {
  const saved = await kvJson(env, "night", []);
  if (!Array.isArray(saved) || !saved.length) return 0;
  if (await isQuiet(env, now)) return 0;
  const events = saved.map(unpackNight);
  const muted = await mutedSet(env);
  let alive = events.filter((e) => !muted.has(e.name.toLowerCase()));
  const portalsLots = alive.filter((e) => e.market === "portals");
  try {
    if (portalsLots.length) {
      const ok = await portals.verify(portalsLots.slice(0, 40));
      alive = alive.filter((e) => e.market !== "portals" || ok.get(`${e.id}|${e.price}`));
    }
  } catch { /* better a slightly stale list than none */ }
  await kvSet(env, "night", "[]");
  const rates = await kvJson(env, "rates", null);
  const template = await linkTemplate(env);
  const top = alive.sort((a, b) => b.at - a.at).slice(0, NIGHT_SHOWN);
  const lines = ["🌅 <b>Пока шли тихие часы</b>", "",
    `Под ваши фильтры подошло лотов: <b>${events.length}</b>, ещё продаётся: <b>${alive.length}</b>.`];
  if (top.length) lines.push("");
  top.forEach((e, i) => {
    if (e.market === "telegram") {
      const off = e.otherFloor > e.price ? " · −" + Math.floor((e.otherFloor-e.price)*100/e.otherFloor) + "%" : "";
      lines.push(`${i+1}. <b>${esc(e.name)}</b> #${esc(e.number)} · ${fmt(e.price)} ⭐${off} · Telegram Market`);
      return;
    }
    const st = e.market === "portals" ? stars(e.price, rates) : null;
    lines.push(`${i + 1}. <b>${esc(e.name)}</b>${e.number ? ` #${esc(e.number)}` : ""} · ${fmt(e.price)} ${e.market === "fragment" ? "TON" : "GRAM"}${st ? ` (≈${grouped(st)} ⭐)` : ""} · ${e.market === "fragment" ? "Fragment" : "Portals"}`);
  });
  if (alive.length > top.length) lines.push(`…и ещё ${alive.length - top.length}.`);
  const kb = top.map((e, i) => [{ text: `${i + 1} · ${e.name}${e.number ? " #" + e.number : ""}`.slice(0, 50), url: lotUrl(e, template) }]);
  kb.push([{ text: "🎯 Мои фильтры", callback_data: "m:filters" }, { text: "🏠 Меню", callback_data: "m:home" }]);
  await enqueue(env, chat, { text: lines.join("\n"), keyboard: kb }, now);
  return alive.length;
}
