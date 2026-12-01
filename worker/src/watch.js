// Filters («Подарок найден»), button editor, cards. Port of watch.py.
import { kvGet, kvSet, kvJson, kvSetJson, wasSent, markSent } from "./db.js";
import { evaluate } from "./valuation.js";
import { esc, send, sendPhoto } from "./telegram.js";
import { Portals } from "./portals.js";
import bundled from "./catalog.json" with { type: "json" };
import { enrich as enrichFragment } from "./fragment.js";

export const MAX_FILTERS = 20;
export const MAX_PER_CYCLE = 25;
const PAGE = 12;
const MARKET_URL = "https://t.me/portals";
const FIELDS = { "модель": "model", model: "model", "фон": "backdrop", backdrop: "backdrop",
                 "узор": "symbol", "символ": "symbol", symbol: "symbol", "до": "max", max: "max" };
export const KINDS = { nft: ["name", "🎁 НФТ", "коллекцию"], bd: ["backdrop", "🎨 Фон", "фон"], sym: ["symbol", "🔹 Узор", "узор"] };
export const DISCOUNTS = [10, 20, 30, 40, 50, 60];
export const MARKETS = { portals: "Portals", fragment: "Fragment", any: "Все маркеты", telegram: "Telegram Маркет" };
const AVAILABLE = new Set(["portals", "fragment", "any"]);
const UNITS = { portals: "GRAM", fragment: "TON" };
const MAX_ENRICH = 8;
export const USAGE = "Добавить фильтр:\n<code>/watch Plush Pepe</code>\n" +
  "<code>/watch Plush Pepe | модель Pepe with Heart | фон Dusty Rose | узор Coconut | до 150</code>\n" +
  "<code>/watch * | до 5</code> — любая коллекция дешевле 5\n" +
  "Названия пишутся так же, как на Portals (обычно по-английски). Регистр не важен.";

const BACK = [{ text: "⬅️ Назад", callback_data: "wf:home" }];
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");

export const filters = (env) => kvJson(env, "watch_filters", []).then((v) => (Array.isArray(v) ? v : []));
const saveFilters = (env, items) => kvSetJson(env, "watch_filters", items);

export function parse(text) {
  const parts = text.replaceAll(";", "|").split("|").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) throw new Error("Укажите коллекцию или «*».");
  const name = parts[0].slice(0, 64);
  const item = { id: rand(), name: name === "*" ? "" : name };
  for (const part of parts.slice(1)) {
    const space = part.indexOf(" ");
    const word = space < 0 ? part : part.slice(0, space);
    const value = space < 0 ? "" : part.slice(space + 1).trim();
    const field = FIELDS[word.toLowerCase()];
    if (!field || !value) throw new Error(`Не понял «${esc(part.slice(0, 40))}». Поля: модель, фон, узор, до.`);
    if (field === "max") {
      const n = Number(value.replace(",", "."));
      if (!Number.isFinite(n) || n <= 0) throw new Error("После «до» нужно положительное число.");
      item.max = String(n);
    } else item[field] = value.slice(0, 64);
  }
  if (!item.name && !item.max && !item.model && !item.backdrop && !item.symbol) {
    throw new Error("Фильтр «*» без условий присылал бы каждый лот. Добавьте хотя бы «до цена».");
  }
  return item;
}

export async function add(env, text) {
  const items = await filters(env);
  if (items.length >= MAX_FILTERS) return `Можно сохранить до ${MAX_FILTERS} фильтров. Удалите лишние в /watch.`;
  let item;
  try {
    item = parse(text);
  } catch (e) {
    return `⚠️ ${e.message}\n\n${USAGE}`;
  }
  items.push(item);
  await saveFilters(env, items);
  return "✅ Фильтр сохранён: " + describe(item) + "\nНовые подходящие лоты придут в течение минуты.";
}

export async function remove(env, id) {
  await saveFilters(env, (await filters(env)).filter((f) => f.id !== id));
}

export function describe(item) {
  const bits = [`<b>${esc(item.name || "любая коллекция")}</b>`];
  for (const [f, label] of [["model", "модель"], ["backdrop", "фон"], ["symbol", "узор"]]) {
    if (item[f]) bits.push(`${label} ${esc(item[f])}`);
  }
  if (item.max) bits.push(`до ${esc(item.max)}`);
  if (item.discount) bits.push(`скидка от ${Number(item.discount)}%`);
  if (item.market && item.market !== "portals") bits.push(esc(MARKETS[item.market] ?? item.market));
  return bits.join(" · ");
}

export async function menu(env) {
  const items = await filters(env);
  const lines = items.length
    ? ["🎯 <b>Ваши фильтры</b>", "", ...items.map((f, i) => `${i + 1}. ${describe(f)}`)]
    : ["🎯 <b>Фильтров пока нет</b>"];
  lines.push("", "Нажмите «➕ Новый фильтр» или добавьте текстом:", USAGE);
  const kb = [[{ text: "➕ Новый фильтр", callback_data: "wf:home" }, { text: "🧪 Пример", callback_data: "watch:example" }],
    ...items.map((f, i) => [{ text: `❌ Удалить ${i + 1}`, callback_data: "watch:del:" + f.id }]),
    [{ text: "⬅️ Меню", callback_data: "menu:main" }]];
  return [lines.join("\n"), kb];
}

const norm = (s) => String(s ?? "").trim().toLowerCase();

const marketOk = (ev, f) => (f.market || "portals") === "any" || (f.market || "portals") === ev.market;
const needsAttrs = (f) => Boolean(f.model || f.backdrop || f.symbol || f.discount);

// Name, market and price only: decides whether fetching a lot's attributes is worth a request.
export function matchesBasic(ev, f) {
  if (!marketOk(ev, f)) return false;
  if (f.name && norm(ev.name) !== norm(f.name)) return false;
  return !(f.max && ev.price > Number(f.max));
}

export function matches(ev, f, sales, now, margin = 10) {
  if (!matchesBasic(ev, f)) return false;
  for (const field of ["model", "backdrop", "symbol"]) {
    if (f[field] && norm(ev[field]) !== norm(f[field])) return false;
  }
  // The discount is measured against recent Portals sales (Portals and Fragment price in the same coin).
  if (f.discount && !(sales && evaluate(ev, sales, Number(f.discount), now, margin))) return false;
  return true;
}

const fmtPrice = (p, unit) => `${+p} ${unit}`;

const grouped = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// Approximate price in Telegram Stars from the StarPrice exchange rates (RUB per GRAM and per star).
export function stars(price, rates) {
  const g = Number(rates?.gram_rub), s = Number(rates?.star_rub);
  return g > 0 && s > 0 ? (price * g) / s : null;
}

export function card(ev, unit, rates = null) {
  unit = UNITS[ev.market] ?? unit;
  const st = stars(ev.price, rates);
  return ["🎯 <b>Подарок найден</b>",
    `<b>${esc(ev.name)}</b>${ev.number ? " #" + esc(ev.number) : ""}`,
    `<b>${esc(fmtPrice(ev.price, unit))}${st ? ` (≈${grouped(st)} ⭐)` : ""}</b>`, "",
    `🎨 Фон: ${esc(ev.backdrop || "—")}`, `🧩 Модель: ${esc(ev.model || "—")}`,
    `🔹 Узор: ${esc(ev.symbol || "—")}`, `🏪 Маркет: ${MARKETS[ev.market] ?? esc(ev.market)}`].join("\n");
}

// Portals lot link. The default is the usual Mini App share form; /link lets the owner correct it.
export const DEFAULT_LINK = "https://t.me/portals/market?startapp=gift_{id}";
const LINK_HOSTS = new Set(["t.me", "telegram.me", "portal-market.com", "portals.tg"]);

export function validateTemplate(t) {
  if (typeof t !== "string" || t.length > 300 || /[\s<>"]/.test(t)) return "Ссылка не должна содержать пробелов и кавычек.";
  if (t.split("{id}").length !== 2) return "В ссылке должен быть ровно один {id} — на его место подставится идентификатор лота.";
  let u;
  try { u = new URL(t.replace("{id}", "x")); } catch { return "Это не ссылка."; }
  if (u.protocol !== "https:" || u.username || u.password) return "Нужна ссылка https без логина и пароля.";
  if (!LINK_HOSTS.has(u.hostname.toLowerCase())) return "Разрешены только ссылки t.me, telegram.me, portal-market.com и portals.tg.";
  return null;
}

export const linkTemplate = async (env) => (await kvGet(env, "link_template", "")) || DEFAULT_LINK;
export const lotUrl = (ev, template) => ev.link || (ev.market === "portals" && ev.id ? template.replace("{id}", encodeURIComponent(ev.id)) : MARKET_URL);

const cardKeyboard = (ev, template = DEFAULT_LINK) => [[{ text: `Открыть на ${MARKETS[ev.market] ?? "маркете"} ↗`, url: lotUrl(ev, template) }],
  [{ text: "⚙️ Изменить фильтр", callback_data: "watch:menu" }]];

// --- catalog of names for the pickers -------------------------------------------------
export async function learn(env, events) {
  const stmts = [];
  const add = (kind, collection, value) => stmts.push(
    env.DB.prepare("INSERT OR IGNORE INTO catalog VALUES (?,?,?)").bind(kind, collection, value));
  for (const e of events) {
    const name = (e.name || "").trim();
    if (!name || name.toLowerCase() === "unknown") continue;
    add("nft", "", name);
    if (e.backdrop?.trim()) add("bd", name, e.backdrop.trim());
    if (e.symbol?.trim()) add("sym", name, e.symbol.trim());
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
}

const byName = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });
export const catalogOf = (env) => env.CATALOG ?? bundled;

const ci = (o, name) => {   // case-insensitive lookup of a collection in a name -> list map
  const key = Object.keys(o ?? {}).find((k) => k.toLowerCase() === String(name).toLowerCase());
  return key ? o[key] : [];
};

// Full lists come from the bundled Portals catalog; names seen on the market are added on top.
export async function options(env, kind, collection = "") {
  const cat = catalogOf(env);
  let base;
  if (kind === "nft") base = cat.collections ?? [];
  else if (kind === "bd") base = collection && ci(cat.backdropsBy, collection).length ? ci(cat.backdropsBy, collection) : cat.allBackdrops ?? [];
  else base = collection ? ci(cat.symbols, collection) : Object.values(cat.symbols ?? {}).flat();
  const q = kind !== "nft" && collection
    ? env.DB.prepare("SELECT DISTINCT value FROM catalog WHERE kind=? AND lower(collection)=lower(?)").bind(kind, collection)
    : env.DB.prepare("SELECT DISTINCT value FROM catalog WHERE kind=?").bind(kind);
  const learned = (await q.all()).results.map((r) => r.value);
  return [...new Set([...base, ...learned])].sort(byName);
}

const draftOf = async (env) => ({ market: "portals", ...(await kvJson(env, "watch_draft", {})) });
const saveDraft = (env, d) => kvSetJson(env, "watch_draft", d);

export async function editor(env) {
  const d = await draftOf(env);
  const rows = [["🎁 НФТ", d.name || "любая коллекция"], ["🎨 Фон", d.backdrop || "любой"], ["🔹 Узор", d.symbol || "любой"],
    ["📉 Скидка", d.discount ? `от ${d.discount}%` : "не важна"], ["🏪 Маркет", MARKETS[d.market] ?? "Portals"]];
  let text = "🎯 <b>Новый фильтр</b>\n\n" + rows.map(([k, v]) => `${k}: <b>${esc(v)}</b>`).join("\n");
  if (d.max) text += `\n💰 Цена: до <b>${esc(d.max)}</b>`;
  text += "\n\nВыберите условия кнопками и нажмите «Сохранить». Скидка считается к медиане недавних продаж на Portals " +
    "такой же модели; если продаж мало, лот с фильтром по скидке не придёт. Цена «до» — в валюте маркета (Portals GRAM, Fragment TON).";
  return [text, [
    [{ text: "🎁 НФТ", callback_data: "wf:list:nft:0" }, { text: "🎨 Фон", callback_data: "wf:list:bd:0" },
     { text: "🔹 Узор", callback_data: "wf:list:sym:0" }],
    [{ text: "📉 Скидка", callback_data: "wf:disc" }, { text: "🏪 Маркет", callback_data: "wf:mkt" }],
    [{ text: "✅ Сохранить фильтр", callback_data: "wf:save" }, { text: "♻️ Сбросить", callback_data: "wf:reset" }],
    [{ text: "📋 Мои фильтры", callback_data: "watch:menu" }]]];
}

async function picker(env, kind, page) {
  const [, title, what] = KINDS[kind];
  const collection = kind === "nft" ? "" : (await draftOf(env)).name || "";
  let values = await options(env, kind, collection);
  if (kind === "sym" && !values.length && collection) values = await options(env, kind);
  await kvSetJson(env, "watch_list:" + kind, values);
  const pages = Math.max(1, Math.ceil(values.length / PAGE));
  page = Math.min(Math.max(page, 0), pages - 1);
  const chunk = values.slice(page * PAGE, (page + 1) * PAGE);
  const kb = [[{ text: kind === "nft" ? "Любая" : "Любой", callback_data: `wf:pick:${kind}:-1` }]];
  for (let i = 0; i < chunk.length; i += 2) {
    kb.push(chunk.slice(i, i + 2).map((v, j) => ({ text: v.slice(0, 30), callback_data: `wf:pick:${kind}:${page * PAGE + i + j}` })));
  }
  const nav = [];
  if (page > 0) nav.push({ text: "◀️", callback_data: `wf:list:${kind}:${page - 1}` });
  nav.push({ text: `${page + 1}/${pages}`, callback_data: `wf:list:${kind}:${page}` });
  if (page < pages - 1) nav.push({ text: "▶️", callback_data: `wf:list:${kind}:${page + 1}` });
  kb.push(nav, BACK);
  const note = kind === "sym" && collection ? ` для ${esc(collection)}` : "";
  let text = `${title}: выберите ${what}${note}. Всего вариантов: ${values.length}.`;
  if (kind !== "nft" && !collection) text += "\nЧтобы увидеть варианты именно этой коллекции, сначала выберите её кнопкой «НФТ».";
  return [text, kb];
}

// Returns [text, keyboard] for wf:* buttons, or null.
export async function onCallback(env, data) {
  const p = data.split(":");
  if (data === "wf:home") return editor(env);
  if (data === "wf:reset") { await kvSet(env, "watch_draft", "{}"); return editor(env); }
  if (p.length === 4 && p[1] === "list" && KINDS[p[2]] && /^\d+$/.test(p[3])) return picker(env, p[2], Number(p[3]));
  if (p.length === 4 && p[1] === "pick" && KINDS[p[2]]) {
    const field = KINDS[p[2]][0];
    const idx = Number(p[3]);
    const values = await kvJson(env, "watch_list:" + p[2], []);
    if (!Number.isInteger(idx) || idx >= values.length) return editor(env);
    const d = await draftOf(env);
    if (idx >= 0) d[field] = values[idx]; else delete d[field];
    if (p[2] === "nft") delete d.symbol;   // patterns differ between collections
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:disc") {
    const kb = [[{ text: "Не важна", callback_data: "wf:d:0" }],
      ...[0, 3].map((i) => DISCOUNTS.slice(i, i + 3).map((v) => ({ text: `от ${v}%`, callback_data: `wf:d:${v}` }))), BACK];
    return ["📉 Минимальная скидка к рыночной оценке:", kb];
  }
  if (p.length === 3 && p[1] === "d" && /^\d+$/.test(p[2])) {
    const d = await draftOf(env);
    if (DISCOUNTS.includes(Number(p[2]))) d.discount = Number(p[2]); else delete d.discount;
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:mkt") {
    return ["🏪 Маркет. Подключены Portals и Fragment. Telegram Маркет появится позже: он доступен только через личный аккаунт.",
      [...Object.entries(MARKETS).map(([m, label]) => [{ text: (AVAILABLE.has(m) ? "" : "⏳ ") + label, callback_data: "wf:m:" + m }]), BACK]];
  }
  if (p.length === 3 && p[1] === "m" && MARKETS[p[2]]) {
    if (!AVAILABLE.has(p[2])) {
      const [text, kb] = await editor(env);
      return [`⏳ ${MARKETS[p[2]]} пока не подключён.\n\n${text}`, kb];
    }
    const d = await draftOf(env);
    d.market = p[2];
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:save") {
    const d = await draftOf(env);
    if (!["name", "backdrop", "symbol", "discount", "max"].some((k) => d[k])) {
      const [text, kb] = await editor(env);
      return ["⚠️ Выберите хотя бы одно условие, иначе бот присылал бы каждый лот.\n\n" + text, kb];
    }
    const items = await filters(env);
    if (items.length >= MAX_FILTERS) return [`Можно сохранить до ${MAX_FILTERS} фильтров. Удалите лишние.`, (await menu(env))[1]];
    const item = { id: rand() };
    for (const k of ["name", "backdrop", "symbol", "discount", "max", "market"]) if (d[k]) item[k] = d[k];
    items.push(item);
    await saveFilters(env, items);
    await kvSet(env, "watch_draft", "{}");
    const [text, kb] = await menu(env);
    return ["✅ Фильтр сохранён: " + describe(item) + "\n\n" + text, kb];
  }
  return null;
}

// --- alerts ------------------------------------------------------------------------------
export const sidOf = (ev) => `watch:${ev.market}:${ev.id}:${+ev.price}`;

export async function run(env, portals, listings, sales, now, chat, { maxAgeMin = 45, unit = "GRAM", enrich = enrichFragment, silent = false } = {}) {
  const items = await filters(env);
  if (!items.length || !chat) return { sent: 0, error: null };
  const maxAge = maxAgeMin * 60e3;
  const found = new Map();
  let budget = MAX_ENRICH;
  for (const ev of [...listings].sort((a, b) => a.at - b.at)) {
    if (now - ev.at > maxAge || ev.at > now + 5 * 60e3) continue;
    const sid = sidOf(ev);
    if (found.has(sid) || (await wasSent(env, sid))) continue;
    const basic = items.filter((f) => matchesBasic(ev, f));
    if (!basic.length) continue;
    if (ev.market === "fragment" && !ev.enriched && basic.some(needsAttrs) && budget > 0) {
      budget--;
      await enrich(ev);
    }
    if (items.some((f) => matches(ev, f, sales, now))) found.set(sid, ev);
  }
  const pending = [...found].slice(0, MAX_PER_CYCLE);
  if (!pending.length) return { sent: 0, error: null };
  if (silent) {                      // first Fragment pass: remember what is already listed, announce nothing
    for (const [sid] of pending) await markSent(env, sid, now);
    return { sent: 0, error: null };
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
  const rates = await kvJson(env, "rates", null);
  const template = await linkTemplate(env);
  for (const [sid, ev] of pending) {
    if (!verified.get(`${ev.id}|${ev.price}`)) continue;
    const text = card(ev, unit, rates);
    const kb = cardKeyboard(ev, template);
    try {
      if (ev.photo) {
        try { await sendPhoto(env, chat, ev.photo, text, kb); }
        catch (e) { if (e.code !== 400) throw e; await send(env, chat, text, kb); }
      } else await send(env, chat, text, kb);
    } catch (e) {
      error = e.message;
      if (e.code === null) await markSent(env, sid, now);   // unknown outcome: never risk a duplicate
      break;
    }
    await markSent(env, sid, now);
    sent++;
  }
  return { sent, error };
}

// --- example notification ------------------------------------------------------------
const EXAMPLE_PAGES = 5;

// Sends a sample card for `name`: the newest real listing if one is in the latest feed,
// otherwise a card built from the latest recorded sale. Marked as an example; nothing is stored as "sent".
export async function example(env, name, chat, portals = new Portals(env)) {
  const want = norm(name);
  let ev = null;
  let note = "";
  try {
    const recent = await portals.listings(EXAMPLE_PAGES, null);
    ev = recent.filter((e) => norm(e.name) === want).sort((a, b) => b.at - a.at)[0] ?? null;
    if (ev) note = "🧪 <i>Пример уведомления — это реальный лот на Portals прямо сейчас.</i>";
  } catch { /* fall back to the recorded sales below */ }
  if (!ev) {
    const row = await env.DB.prepare(
      "SELECT gift_id,name,model,backdrop,symbol,price,at FROM sales WHERE lower(name)=? ORDER BY at DESC LIMIT 1").bind(want).first();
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
  const rates = await kvJson(env, "rates", null);
  const text = note + "\n\n" + card(ev, "GRAM", rates);
  const kb = cardKeyboard(ev, await linkTemplate(env));
  try {
    if (ev.photo) await sendPhoto(env, chat, ev.photo, text, kb);
    else await send(env, chat, text, kb);
  } catch (e) {
    if (e.code !== 400 || !ev.photo) throw e;
    await send(env, chat, text, kb);
  }
  return ev;
}

// Which collection to show: the one in the command, else the first filter with a name, else a popular default.
export async function exampleName(env, requested) {
  if (requested) return requested.slice(0, 64);
  return (await filters(env)).find((f) => f.name)?.name ?? "Plush Pepe";
}
