// Filters: storage, text syntax, the list screen and the button editor (with search and typed prices).
import { allowance, usableFilters } from "./plans.js";
import { kvSet, kvJson, kvSetJson } from "./db.js";
import { esc } from "./telegram.js";
import { MARKETS } from "./card.js";
import { emojiMap, giftIconId } from "./emoji.js";
import bundled from "./catalog.json" with { type: "json" };

export const MAX_FILTERS = 20;
const PAGE = 12;
const AWAIT_TTL = 10 * 60e3;
const FIELDS = { "модель": "model", model: "model", "фон": "backdrop", backdrop: "backdrop",
                 "узор": "symbol", "символ": "symbol", symbol: "symbol", "до": "max", max: "max" };
export const KINDS = {
  nft: ["name", "🎁 НФТ", "коллекцию"], mdl: ["model", "🧩 Модель", "модель"],
  bd: ["backdrop", "🎨 Фон", "фон"], sym: ["symbol", "🔹 Узор", "узор"],
};
export const DISCOUNTS = [10, 20, 30, 40, 50, 60];
export const PRICES = [1, 3, 5, 10, 25, 50, 100, 250, 500];
export const AVAILABLE = new Set(["portals", "fragment", "any"]);
export const USAGE = "Добавить фильтр текстом:\n<code>/watch Plush Pepe</code>\n" +
  "<code>/watch Plush Pepe | модель Pepe with Heart | фон Dusty Rose | узор Coconut | до 150</code>\n" +
  "<code>/watch * | до 5</code> — любая коллекция дешевле 5";

const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");
const norm = (s) => String(s ?? "").trim().toLowerCase();
const byName = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });

// --- storage ------------------------------------------------------------------------------
export const filters = (env) => kvJson(env, "watch_filters", []).then((v) => (Array.isArray(v) ? v : []));
export const saveFilters = (env, items) => kvSetJson(env, "watch_filters", items);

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
  return "✅ Фильтр сохранён: " + describe(item) + "\nУведомления придут после проверки маркета с учётом вашего тарифа." + (await limitNote(env, items, item));
}

export async function remove(env, id) {
  await saveFilters(env, (await filters(env)).filter((f) => f.id !== id));
}

export function describe(item) {
  const bits = [`<b>${esc(item.name || "любая коллекция")}</b>`];
  for (const [f, label] of [["model", "модель"], ["backdrop", "фон"], ["symbol", "узор"]]) {
    if (item[f]) bits.push(`${label} ${esc(item[f])}`);
  }
  if (item.min) bits.push(`от ${esc(item.min)}`);
  if (item.max) bits.push(`до ${esc(item.max)}`);
  if (item.fromNo && item.fromNo === item.toNo) bits.push("#" + esc(item.fromNo));
  else {
    if (item.fromNo) bits.push("с №" + esc(item.fromNo));
    if (item.toNo) bits.push("по №" + esc(item.toNo));
  }
  if (item.pattern) bits.push(item.pattern === "mirror" ? "зеркальный номер" : "одинаковые цифры");
  if (item.discount) bits.push(`скидка от ${Number(item.discount)}%`);
  if (item.market && item.market !== "portals") bits.push(esc(MARKETS[item.market] ?? item.market));
  return bits.join(" · ");
}

// --- catalog for the pickers ---------------------------------------------------------------
export const catalogOf = (env) => env.CATALOG ?? bundled;
const ci = (o, name) => {
  const key = Object.keys(o ?? {}).find((k) => k.toLowerCase() === String(name).toLowerCase());
  return key ? o[key] : [];
};

// The bundled catalog already lists almost everything, so only names it lacks are written (D1 has a daily row budget).
const knownSets = new Map();
const rememberedBy = new WeakMap();    // per database and Worker instance: rows already written
function known(cat, kind, collection, value) {
  const key = `${kind}|${collection}`;
  let set = knownSets.get(key);
  if (!set || set.cat !== cat) {
    const list = kind === "nft" ? cat.collections : kind === "bd" ? cat.allBackdrops
      : kind === "sym" ? cat.symbols?.[collection] : cat.models?.[collection];
    set = new Set((list ?? []).map((v) => String(v).toLowerCase()));
    set.cat = cat;
    knownSets.set(key, set);
  }
  return set.has(String(value).toLowerCase());
}

export async function learn(env, events) {
  const cat = catalogOf(env);
  let remembered = rememberedBy.get(env.DB);
  if (!remembered) rememberedBy.set(env.DB, remembered = new Set());
  const stmts = [];
  const keys = [];
  const put = (kind, collection, value) => {
    const key = `${kind}|${collection}|${value}`;
    if (remembered.has(key) || keys.includes(key) || known(cat, kind, collection, value)) return;
    keys.push(key);
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO catalog VALUES (?,?,?)").bind(kind, collection, value));
  };
  for (const e of events) {
    const name = (e.name || "").trim();
    if (!name || name.toLowerCase() === "unknown") continue;
    put("nft", "", name);
    if (e.backdrop?.trim()) put("bd", name, e.backdrop.trim());
    if (e.symbol?.trim()) put("sym", name, e.symbol.trim());
    if (e.model?.trim()) put("mdl", name, e.model.trim());
  }
  for (let i = 0; i < stmts.length; i += 50) {
    await env.DB.batch(stmts.slice(i, i + 50));
    for (const k of keys.slice(i, i + 50)) remembered.add(k);       // only after the write succeeded
  }
}

// Full lists come from the bundled Portals catalog; names seen on the market are added on top.
export async function options(env, kind, collection = "") {
  const cat = catalogOf(env);
  let base;
  if (kind === "nft") base = cat.collections ?? [];
  else if (kind === "bd") base = collection && ci(cat.backdropsBy, collection).length ? ci(cat.backdropsBy, collection) : cat.allBackdrops ?? [];
  else if (kind === "mdl") base = collection ? ci(cat.models, collection) : [];
  else base = collection ? ci(cat.symbols, collection) : Object.values(cat.symbols ?? {}).flat();
  const q = kind === "nft" || collection      // exact match: uses the primary key, reads only the matching rows
    ? env.DB.prepare("SELECT value FROM catalog WHERE kind=? AND collection=?").bind(kind, kind === "nft" ? "" : collection)
    : env.DB.prepare("SELECT DISTINCT value FROM catalog WHERE kind=?").bind(kind);
  const learned = kind === "mdl" && !collection ? [] : (await q.all()).results.map((r) => r.value);
  return [...new Set([...base, ...learned])].sort(byName);
}

// --- templates ------------------------------------------------------------------------------
const TEMPLATES = {
  d30: ["🔥 Скидка от 30% на всё", { discount: 30 }, "любая коллекция на Portals, цена минимум на 30% ниже оценки"],
  d50: ["💎 Скидка от 50% на всё", { discount: 50 }, "редкие и очень выгодные лоты"],
  any30: ["🌐 Скидка от 30%: Portals и Fragment", { discount: 30, market: "any" }, "на обоих маркетах"],
};

export async function templatesScreen(env, notice = "") {
  const popular = (await kvJson(env, "popular", [])).filter((n) => typeof n === "string").slice(0, 6);
  const lines = [...(notice ? [notice, ""] : []), "⚡ <b>Готовые шаблоны фильтров</b>", "",
    "Нажмите на шаблон — фильтр создастся сразу. Потом его можно изменить в «🎯 Мои фильтры» (✏️).", ""];
  for (const [, [label, , hint]] of Object.entries(TEMPLATES)) lines.push(`${label} — ${hint}`);
  if (popular.length) lines.push("", "🔥 <b>Популярные коллекции</b> (по числу продаж) — скидка от 20% на каждую.");
  const kb = Object.entries(TEMPLATES).map(([key, [label]]) => [{ text: label, callback_data: "t:" + key }]);
  for (let i = 0; i < popular.length; i += 2) {
    kb.push(popular.slice(i, i + 2).map((n, j) => ({ text: `${n} −20%`.slice(0, 30), callback_data: `t:p:${i + j}` })));
  }
  kb.push([{ text: "➕ Свой фильтр", callback_data: "wf:new" }, { text: "📋 Мои фильтры", callback_data: "m:filters" }], [{ text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

export async function onTemplate(env, data) {
  const parts = data.split(":");
  let fields = null;
  if (data === "t:menu") return templatesScreen(env);
  if (parts[1] === "p" && /^\d+$/.test(parts[2] ?? "")) {
    const name = (await kvJson(env, "popular", []))[Number(parts[2])];
    if (typeof name === "string") fields = { name, discount: 20 };
  } else if (TEMPLATES[parts[1]]) fields = { ...TEMPLATES[parts[1]][1] };
  if (!fields) return templatesScreen(env);
  const items = await filters(env);
  if (items.length >= MAX_FILTERS) return listScreen(env, `Можно сохранить до ${MAX_FILTERS} фильтров. Удалите лишние.`);
  const same = items.find((f) => ["name", "discount", "market", "model", "backdrop", "symbol", "max"].every((k) => String(f[k] ?? "") === String(fields[k] ?? "")));
  if (same) return listScreen(env, "Такой фильтр уже есть: " + describe(same));
  items.push({ id: rand(), ...fields });
  await saveFilters(env, items);
  return listScreen(env, `✅ Фильтр добавлен: ${describe(fields)}\nУведомления придут после проверки маркета с учётом вашего тарифа.`);
}

// --- list screen ----------------------------------------------------------------------------
// FREE (once the limits are switched on): which saved filters do not work on this tariff.
export async function lockedOf(env, items) {
  const a = await allowance(env);
  if (!a.enforced) return new Set();
  const ok = new Set(usableFilters(items, a.limits));
  return new Set(items.filter((f) => !ok.has(f)));
}
export async function limitNote(env, items, item) {
  const locked = await lockedOf(env, items);
  return locked.has(item) ? "\n\n🔒 На тарифе FREE этот фильтр не работает: до 2 коллекций и только базовые условия (цена, маркет). Снять ограничения: /premium" : "";
}

export async function listScreen(env, notice = "") {
  const items = await filters(env);
  const locked = await lockedOf(env, items);
  const icons = items.length ? await emojiMap(env).catch(() => null) : null;
  const iconFor = f => f.name ? giftIconId(icons, f.name) : null;
  const lines = [];
  if (notice) lines.push(notice, "");
  if (items.length) {
    lines.push(`🎯 <b>Мои фильтры</b> · ${items.length}/${MAX_FILTERS}`, "");
    items.forEach((f, i) => lines.push(`${f.paused ? "⏸" : locked.has(f) ? "🔒" : "▶️"} <b>${i + 1}.</b> ${iconFor(f) ? `<tg-emoji emoji-id="${iconFor(f)}">🎁</tg-emoji> ` : ""}${describe(f)}${f.paused ? " — <i>на паузе</i>" : ""}${locked.has(f) ? " — <i>только в PREMIUM</i>" : ""}`));
    if (locked.size) lines.push("", "🔒 Тариф FREE: до 2 коллекций, базовые фильтры. Подробнее: /premium");
  } else {
    lines.push("🎯 <b>Фильтров пока нет</b>", "",
      "Фильтр говорит боту, какие подарки вам присылать: коллекция, модель, фон, узор, цена, скидка и маркет.",
      "Проще всего начать с «⚡ Шаблонов»: готовые фильтры в одно касание. Или нажмите «➕ Новый фильтр».");
  }
  const kb = items.flatMap((f, i) => [
    [{ text: `${i + 1}. ${f.name || "Любая коллекция"}`, callback_data: "f:edit:" + f.id,
       ...(iconFor(f) ? { icon_custom_emoji_id: iconFor(f) } : {}) }],
    [
      { text: "✏️ Изменить", callback_data: "f:edit:" + f.id },
      { text: f.paused ? "▶️ Включить" : "⏸ Пауза", callback_data: "f:pause:" + f.id },
      { text: "🗑 Удалить", callback_data: "f:del:" + f.id },
    ],
  ]);
  if (env.APP_URL) kb.unshift([{text:"🔎 Telegram Market · Изменить в приложении",web_app:{url:env.APP_URL+"/app?tab=watch"}}]);
  kb.push([{ text: "➕ Новый фильтр", callback_data: "wf:new" }, { text: "⚡ Шаблоны", callback_data: "t:menu" }],
    [{ text: "🧪 Пример", callback_data: "watch:example" }, { text: "🔥 Лучшие предложения", callback_data: "m:deals" }]);
  kb.push([{ text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

export async function onFilterAction(env, data) {
  const [, action, id] = data.split(":");
  const items = await filters(env);
  const i = items.findIndex((f) => f.id === id);
  if (i < 0) return listScreen(env, "Этого фильтра уже нет.");
  if (action === "del") {
    const [gone] = items.splice(i, 1);
    await saveFilters(env, items);
    return listScreen(env, "🗑 Удалён: " + describe(gone));
  }
  if (action === "pause") {
    items[i].paused = !items[i].paused;
    await saveFilters(env, items);
    return listScreen(env, items[i].paused ? "⏸ Фильтр приостановлен." : "▶️ Фильтр снова работает.");
  }
  if (action === "edit") {
    const { id: fid, paused, ...fields } = items[i];
    await kvSetJson(env, "watch_draft", { ...fields, market: fields.market ?? "portals", editId: fid, editNo: i + 1, original: JSON.stringify(items[i]) });
    return editor(env);
  }
  return listScreen(env);
}

// --- editor -----------------------------------------------------------------------------------
export const draftOf = async (env) => ({ market: env.TELEGRAM_MARKET_SECRET ? "telegram" : "portals", ...(await kvJson(env, "watch_draft", {})) });
const saveDraft = (env, d) => kvSetJson(env, "watch_draft", d);
const BACK = [{ text: "⬅️ Назад", callback_data: "wf:home" }];
const mark = (on, text) => (on ? "✅ " : "") + text;

export async function editor(env, notice = "") {
  const d = await draftOf(env);
  const v = (x, empty) => (x ? `<b>${esc(x)}</b>` : `<i>${empty}</i>`);
  const lines = [
    notice ? notice + "\n" : "",
    d.editId ? `✏️ <b>Фильтр №${d.editNo}</b>` : "🎯 <b>Новый фильтр</b>", "",
    `🎁 НФТ: ${v(d.name, "любая коллекция")}`,
    `🧩 Модель: ${v(d.model, "любая")}`,
    `🎨 Фон: ${v(d.backdrop, "любой")}`,
    `🔹 Узор: ${v(d.symbol, "любой")}`,
    ...(d.fromNo || d.toNo || d.pattern || d.min ? [`Условия из приложения · ${describe({name:d.name,fromNo:d.fromNo,toNo:d.toNo,pattern:d.pattern,min:d.min})}`] : []),
    `💰 Цена: ${d.max ? `до <b>${esc(d.max)}</b>` : "<i>любая</i>"}`,
    `📉 Скидка: ${d.discount ? `от <b>${d.discount}%</b>` : "<i>не важна</i>"}`,
    `🏪 Маркет: <b>${esc(MARKETS[d.market] ?? "Portals")}</b>`,
    "",
    d.market === "telegram" ? "<i>Цена в Stars. Скидка считается от самого дешёвого другого лота этой коллекции в Telegram Market.</i>" :
    "<i>Скидка — к медиане недавних продаж такой же модели на Portals. Цена — в валюте маркета: Portals GRAM, Fragment TON, Telegram Stars. В «Все маркеты» Telegram Маркет ищет по выбранной коллекции без лимита цены и скидки. Для лимита в Stars выберите Telegram Маркет отдельно.</i>",
  ].filter((l, i) => i || l);
  const kb = [
    [{ text: mark(d.name, "🎁 НФТ"), callback_data: "wf:list:nft:0" }, { text: mark(d.model, "🧩 Модель"), callback_data: "wf:list:mdl:0" }],
    [{ text: mark(d.backdrop, "🎨 Фон"), callback_data: "wf:list:bd:0" }, { text: mark(d.symbol, "🔹 Узор"), callback_data: "wf:list:sym:0" }],
    [{ text: mark(d.max, "💰 Цена"), callback_data: "wf:price" }, { text: mark(d.discount, "📉 Скидка"), callback_data: "wf:disc" }],
    [{ text: "🏪 Маркет", callback_data: "wf:mkt" }],
    [{ text: d.editId ? "✅ Сохранить изменения" : "✅ Сохранить фильтр", callback_data: "wf:save" }, { text: "♻️ Сбросить", callback_data: "wf:reset" }],
    [{ text: "📋 Мои фильтры", callback_data: "m:filters" }, { text: "🏠 Меню", callback_data: "m:home" }],
  ];
  return [lines.join("\n"), kb];
}

async function picker(env, kind, page, values = null, query = "") {
  const [field, title, what] = KINDS[kind];
  const d = await draftOf(env);
  const collection = kind === "nft" ? "" : d.name || "";
  if (kind === "mdl" && !collection) {
    return ["🧩 Моделей тысячи, и у каждой коллекции свои. Сначала выберите коллекцию.",
      [[{ text: "🎁 Выбрать НФТ", callback_data: "wf:list:nft:0" }], BACK]];
  }
  if (!values) {
    values = await options(env, kind, collection);
    if (kind === "sym" && !values.length && collection) values = await options(env, kind);
  }
  await kvSetJson(env, "watch_list:" + kind, values);
  const pages = Math.max(1, Math.ceil(values.length / PAGE));
  page = Math.min(Math.max(page, 0), pages - 1);
  const chunk = values.slice(page * PAGE, (page + 1) * PAGE);
  const current = norm(d[field]);
  const kb = [[{ text: mark(!d[field], kind === "nft" || kind === "mdl" ? "Любая" : "Любой"), callback_data: `wf:pick:${kind}:-1` },
               { text: "🔎 Поиск", callback_data: `wf:find:${kind}` }]];
  const icons = kind === "nft" ? await emojiMap(env).catch(() => null) : null;     // custom emoji left of the name (confirmed ones only)
  for (let i = 0; i < chunk.length; i += 2) {
    kb.push(chunk.slice(i, i + 2).map((v, j) => {
      const icon = giftIconId(icons, v);
      return { text: mark(norm(v) === current, v.slice(0, 28)), callback_data: `wf:pick:${kind}:${page * PAGE + i + j}`,
        ...(icon ? { icon_custom_emoji_id: icon } : {}) };
    }));
  }
  const nav = [];
  if (page > 0) nav.push({ text: "◀️", callback_data: `wf:list:${kind}:${page - 1}` });
  nav.push({ text: `${page + 1}/${pages}`, callback_data: `wf:list:${kind}:${page}` });
  if (page < pages - 1) nav.push({ text: "▶️", callback_data: `wf:list:${kind}:${page + 1}` });
  kb.push(nav, BACK);
  const note = kind !== "nft" && collection ? ` для <b>${esc(collection)}</b>` : "";
  let text = `${title}: выберите ${what}${note}.\n` + (query ? `🔎 «${esc(query)}»: найдено ${values.length}.` : `Всего вариантов: ${values.length}.`);
  if (kind !== "nft" && !collection) text += "\n<i>Чтобы увидеть варианты именно одной коллекции, сначала выберите её кнопкой «🎁 НФТ».</i>";
  if (!values.length && query) text += "\nПопробуйте написать короче или по-английски.";
  return [text, kb];
}

const priceScreen = (d) => {
  const kb = [];
  const prices = d.market === "telegram" ? [100,250,500,750,1000,1500,2500,5000,10000] : PRICES;
  for (let i = 0; i < prices.length; i += 3) {
    kb.push(prices.slice(i, i + 3).map((p) => ({ text: mark(Number(d.max) === p, `до ${p}`), callback_data: `wf:p:${p}` })));
  }
  kb.push([{ text: mark(!d.max, "Любая"), callback_data: "wf:p:0" }, { text: "✍️ Своя цена", callback_data: "wf:pcustom" }], BACK);
  return ["💰 Максимальная цена лота (Portals — GRAM, Fragment — TON, Telegram Маркет — Stars):", kb];
};

// Returns [text, keyboard] for wf:* buttons, or null.
export async function onCallback(env, data) {
  const p = data.split(":");
  if (data === "wf:home") return editor(env);
  if (data === "wf:new" || data === "wf:reset") { await kvSet(env, "watch_draft", "{}"); return editor(env); }
  if (p.length === 4 && p[1] === "list" && KINDS[p[2]] && /^\d+$/.test(p[3])) return picker(env, p[2], Number(p[3]));
  if (p.length === 3 && p[1] === "find" && KINDS[p[2]]) {
    await kvSetJson(env, "await", { type: "search", kind: p[2], at: Date.now() });
    return [`🔎 Напишите часть названия (${KINDS[p[2]][2]}), например <code>pepe</code>.`, [BACK]];
  }
  if (p.length === 4 && p[1] === "pick" && KINDS[p[2]]) {
    const field = KINDS[p[2]][0];
    const idx = Number(p[3]);
    const values = await kvJson(env, "watch_list:" + p[2], []);
    if (!Number.isInteger(idx) || idx >= values.length) return editor(env);
    const d = await draftOf(env);
    if (idx >= 0) d[field] = values[idx]; else delete d[field];
    if (p[2] === "nft") { delete d.symbol; delete d.model; }   // patterns and models differ between collections
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:price") return priceScreen(await draftOf(env));
  if (p.length === 3 && p[1] === "p" && /^\d+$/.test(p[2])) {
    const d = await draftOf(env);
    if (PRICES.includes(Number(p[2])) || (d.market === "telegram" && Number(p[2]) > 0 && Number(p[2]) <= 1e7)) d.max = p[2]; else delete d.max;
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:pcustom") {
    await kvSetJson(env, "await", { type: "price", at: Date.now() });
    if ((await draftOf(env)).market === "telegram") return ["✍️ Напишите максимальную цену в Stars, например <code>500</code>.", [BACK]];
    return ["✍️ Напишите максимальную цену числом, например <code>12.5</code>.", [BACK]];
  }
  if (data === "wf:disc") {
    const d = await draftOf(env);

    const kb = [[{ text: mark(!d.discount, "Не важна"), callback_data: "wf:d:0" }],
      ...[0, 3].map((i) => DISCOUNTS.slice(i, i + 3).map((v) => ({ text: mark(d.discount === v, `от ${v}%`), callback_data: `wf:d:${v}` }))), BACK];
    if (d.market === "telegram") {
      kb.splice(-1,0,[{text:"✍️ Свой процент",callback_data:"wf:percent"}]);
      return ["📉 На сколько процентов дешевле остальных лотов коллекции? Если следующий стоит 500 ⭐, при 20% подойдут цены до 400 ⭐ включительно.", kb];
    }
    return ["📉 Минимальная скидка к рыночной оценке (медиана недавних продаж такой же модели):", kb];
  }
  if (data === "wf:percent" && (await draftOf(env)).market === "telegram") {
    await kvSetJson(env,"await",{type:"percent",at:Date.now()});
    return ["Введите целое число от 1 до 99, например 15.",[BACK]];
  }
  if (p.length === 3 && p[1] === "d" && /^\d+$/.test(p[2])) {
    const d = await draftOf(env);
    if (DISCOUNTS.includes(Number(p[2]))) d.discount = Number(p[2]); else delete d.discount;
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:mkt") {
    const d = await draftOf(env);
    return ["🏪 Где искать. Telegram Маркет доступен при подключённом сборщике.",
      [...Object.entries(MARKETS).map(([m, label]) => [{ text: ((AVAILABLE.has(m) || (m === "telegram" && env.TELEGRAM_MARKET_SECRET)) ? mark(d.market === m, label) : "⏳ " + label), callback_data: "wf:m:" + m }]), BACK]];
  }
  if (p.length === 3 && p[1] === "m" && MARKETS[p[2]]) {
    if (!AVAILABLE.has(p[2]) && !(p[2] === "telegram" && env.TELEGRAM_MARKET_SECRET)) return editor(env, `⏳ ${MARKETS[p[2]]} пока не подключён.`);
    const d = await draftOf(env);
    if (p[2] !== d.market && (p[2] === "telegram" || d.market === "telegram")) { delete d.min; delete d.max; delete d.discount; }
    d.market = p[2];
    await saveDraft(env, d);
    return editor(env);
  }
  if (data === "wf:save") {
    const d = await draftOf(env);
    if (d.market === "telegram" && (!d.name || (d.max && !Number.isInteger(+d.max)))) return editor(env,"Выберите коллекцию и целую цену в Stars.");
    if (+d.min > +d.max) return editor(env,"Максимальная цена меньше минимальной.");
    if (!["name", "model", "backdrop", "symbol", "discount", "max"].some((k) => d[k])) {
      return editor(env, "⚠️ Выберите хотя бы одно условие, иначе бот присылал бы каждый лот.");
    }
    const items = await filters(env);
    const fields = {};
    for (const k of ["name", "model", "backdrop", "symbol", "discount", "max", "market", "min", "fromNo", "toNo", "pattern"]) if (d[k]) fields[k] = d[k];
    const i = d.editId ? items.findIndex((f) => f.id === d.editId) : -1;
    if (d.editId && i < 0) return listScreen(env, "Фильтр уже удалён.");
    if (i >= 0 && d.original && JSON.stringify(items[i]) !== d.original) return listScreen(env, "Фильтр уже изменился. Откройте его заново.");
    if (i >= 0) {
      items[i] = { id: d.editId, ...fields, ...(items[i].paused ? { paused: true } : {}) };
    } else {
      if (items.length >= MAX_FILTERS) return listScreen(env, `Можно сохранить до ${MAX_FILTERS} фильтров. Удалите лишние.`);
      items.push({ id: rand(), ...fields });
    }
    await saveFilters(env, items);
    await kvSet(env, "watch_draft", "{}");
    return listScreen(env, `✅ ${i >= 0 ? "Изменения сохранены" : "Фильтр сохранён"}: ${describe(fields)}\nУведомления придут после проверки маркета с учётом вашего тарифа.`);
  }
  return null;
}

// Typed input that a button asked for (search text or a price). Returns a screen, or null if nothing was awaited.
export async function onText(env, text, now = Date.now()) {
  const waiting = await kvJson(env, "await", null);
  if (!waiting || now - Number(waiting.at ?? 0) > AWAIT_TTL) return null;
  await kvSet(env, "await", "null");
  if (waiting.type === "percent") {
    const d = await draftOf(env);
    if (d.market !== "telegram") return editor(env);
    const value = String(text).trim().replace(/%$/, "").trim();
    if (!/^[1-9]\d?$/.test(value)) return editor(env,"Укажите целый процент от 1 до 99 через «Скидка».");
    d.discount = Number(value);
    await saveDraft(env,d);
    return editor(env);
  }
  if (waiting.type === "price") {
    const n = Number(String(text).trim().replace(",", "."));
    if (!Number.isFinite(n) || n <= 0 || n > 1e7) return editor(env, "⚠️ Нужна цена положительным числом, например 12.5.");
    const d = await draftOf(env);
    d.max = String(n);
    await saveDraft(env, d);
    return editor(env);
  }
  if (waiting.type === "search" && KINDS[waiting.kind]) {
    const q = String(text).trim().slice(0, 40);
    const d = await draftOf(env);
    const collection = waiting.kind === "nft" ? "" : d.name || "";
    const all = await options(env, waiting.kind, collection);
    const hits = all.filter((v) => norm(v).includes(norm(q)));
    return picker(env, waiting.kind, 0, hits, q);
  }
  return null;
}
