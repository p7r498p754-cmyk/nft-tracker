// The «🎯 Подарок найден» card: text, buttons and delivery (animated gift sticker + card, or photo fallback).
import { kvGet, kvJson } from "./db.js";
import { estimate } from "./valuation.js";
import { esc, send, sendPreview } from "./telegram.js";
import { emojiMap, giftIcon, gramIcon, starIcon } from "./emoji.js";

export const MARKETS = { portals: "Portals", fragment: "Fragment", any: "Все маркеты", telegram: "Telegram Маркет" };
export const UNITS = { portals: "GRAM", fragment: "TON", telegram: "⭐ Stars" };
export const DEFAULT_LINK = "https://t.me/portals/market?startapp=gift_{id}";
const MARKET_URL = "https://t.me/portals";
const LINK_HOSTS = new Set(["t.me", "telegram.me", "portal-market.com", "portals.tg"]);

export const grouped = (n, digits = 0) => {
  const [i, f] = Number(n).toFixed(digits).split(".");
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (f && Number(f) ? "." + f.replace(/0+$/, "") : "");
};
export const fmt = (p) => (p >= 100 ? grouped(p) : String(+Number(p).toFixed(2)));
const price = fmt;

// Approximate price in Telegram Stars from the StarPrice exchange rates (RUB per GRAM and per star).
export function stars(value, rates) {
  const g = Number(rates?.gram_rub), s = Number(rates?.star_rub);
  return g > 0 && s > 0 ? (value * g) / s : null;
}

// Approximate price in US dollars: GRAM -> RUB -> USD with the same rates the Mini App uses.
export function usd(value, rates, usdRub) {
  const g = Number(rates?.gram_rub), k = Number(usdRub);
  return g > 0 && k > 0 ? (value * g) / k : null;
}
const dollars = (n) => "$" + (n >= 100 ? grouped(n) : n >= 1 ? String(+n.toFixed(2)) : String(+n.toFixed(3)));

export const shortName = (name) => String(name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function ago(at, now) {
  const m = Math.max(0, Math.round((now - at) / 60e3));
  if (m < 1) return "только что";
  if (m < 60) return `${m} мин назад`;
  return `${Math.floor(m / 60)} ч ${m % 60} мин назад`;
}

const diff = (value, base) => {
  const d = ((value - base) / base) * 100;
  if (Math.abs(d) < 1) return "на уровне";
  return `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(0)}%`;
};

// ctx: { rates, floor, estimate, now }
export function cardText(ev, ctx = {}) {
  const base = UNITS[ev.market] ?? "GRAM";
  const unit = base === "GRAM" && ctx.emoji?.gram ? `${gramIcon(ctx.emoji)} GRAM` : base;
  const money = (value) => {
    const st = base === "GRAM" ? stars(value, ctx.rates) : null;
    const du = base === "GRAM" ? usd(value, ctx.rates, ctx.usd_rub) : null;
    const approx = [st > 0 ? `≈${grouped(st)} ${starIcon(ctx.emoji)}` : null,
      du > 0 ? `💵 ≈${dollars(du)} USD` : null].filter(Boolean).join(" · ");
    return `<b>${price(value)} ${unit}</b>${approx ? ` (${approx})` : ""}`;
  };
  const estimateLine = ctx.estimate?.value > 0 && ev.market === "portals"
    ? `💡 Оценка по продажам: ${money(ctx.estimate.value)}\nСделок на Portals: ${ctx.estimate.sales} · ${ctx.estimate.tier === "exact" ? "та же модель, фон и узор" : "та же модель"} · цена лота: ${diff(ev.price, ctx.estimate.value)}`
    : "💡 Оценка по продажам: недостаточно сопоставимых продаж с той же моделью, фоном и узором";
  const r = ev.rarity ?? {};
  const attr = (icon, label, value, rar) => `${icon} ${label}: <b>${esc(value || "—")}</b>${rar ? ` · ${rar}%` : ""}`;
  const lines = [
    "🎯 <b>Подарок найден</b>",
    `${giftIcon(ctx.emoji, ev.name)} <b>${esc(ev.name)}</b>${ev.number ? ` #${esc(ev.number)}` : ""}`,
    ctx.premium ? `🏷 Цена объявления: ${money(ev.price)}` : money(ev.price),
    ...(ctx.premium && ev.market !== "telegram" ? [estimateLine] : []),
    "",
    attr("🎨", "Фон", ev.backdrop, r.backdrop),
    attr("🧩", "Модель", ev.model, r.model),
    attr("🔹", "Узор", ev.symbol, r.symbol),
  ];
  const extra = [];
  if (ev.market === "telegram" && ev.otherFloor > ev.price) {
    const pct = Math.floor((ev.otherFloor - ev.price) * 1000 / ev.otherFloor) / 10;
    extra.push(`📉 На <b>${String(pct).replace(".", ",")}%</b> ниже других лотов · следующий от ${price(ev.otherFloor)} ⭐`);
  }
  if (ev.market !== "telegram" && ctx.floor > 0) extra.push(`📊 Мин. цена коллекции: ${price(ctx.floor)} ${unit} (${diff(ev.price, ctx.floor)})`);
  if (ev.market !== "telegram" && !ctx.premium && ctx.estimate?.value > 0) extra.push(`💡 Оценка по ${ctx.estimate.sales} продажам: ${price(ctx.estimate.value)} ${unit} (${diff(ev.price, ctx.estimate.value)})`);
  if (extra.length) lines.push("", ...extra);
  const when = ctx.now && ev.at && ev.market === "portals" ? ` · 🕒 ${ago(ev.at, ctx.now)}` : "";
  lines.push("", `🏪 ${MARKETS[ev.market] ?? esc(ev.market)}${when}`);
  return lines.join("\n");
}

// FREE after the daily limit: a teaser. Only the collection, model, backdrop and pattern are shown; price, number, market, link and
// the gift preview stay hidden until PREMIUM.
export function teaserText(ev) {
  const attr = (icon, label, value) => `${icon} ${label}: <b>${esc(value || "—")}</b>`;
  return ["🔒 <b>Подарок найден</b> · превью", `<b>${esc(ev.name)}</b>`, "",
    attr("🎨", "Фон", ev.backdrop), attr("🧩", "Модель", ev.model), attr("🔹", "Узор", ev.symbol), "",
    "💰 Цена, маркет и ссылка на лот скрыты: дневной лимит FREE исчерпан. Откройте их с PREMIUM."].join("\n");
}
export const teaserKeyboard = () => [
  [{ text: "💎 Открыть цену и ссылку · PREMIUM", callback_data: "p:menu" }],
  [{ text: "⚙️ Фильтры", callback_data: "c:filters" }, { text: "⏸ Пауза 1 ч", callback_data: "c:pause" }],
];

// Backwards-compatible name used by older callers and tests.
export const card = (ev, _unit, rates = null) => cardText(ev, { rates });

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

// Owner's Telegram username (set with /contact): shown in help, settings and to strangers, not under cards
// (lots carry no seller contact: Portals is anonymous and its gifts are held by the market account).
export const DEFAULT_CONTACT = "nishjta";
export const contactOf = async (env) => (await kvGet(env, "contact", "")) || DEFAULT_CONTACT;

export const cardKeyboard = (ev, template = DEFAULT_LINK) => [
  [{ text: `Открыть на ${MARKETS[ev.market] ?? "маркете"} ↗`, url: lotUrl(ev, template) }],
  [{ text: "➕ Следить за коллекцией", callback_data: "c:w:" + shortName(ev.name).slice(0, 50) },
   { text: "🔕 Скрыть", callback_data: "c:m:" + shortName(ev.name).slice(0, 50) }],
  [{ text: "⚙️ Фильтры", callback_data: "c:filters" }, { text: "⏸ Пауза 1 ч", callback_data: "c:pause" }],
];

// Context shown on the card: exchange rates, collection floor and an estimate from recorded sales.
export async function context(env, ev, now, salesRows = null) {
  if (ev.market === "telegram") return { now, emoji: await emojiMap(env, now).catch(() => null) };
  const [rates, floors, crypto] = await Promise.all([kvJson(env, "rates", null), kvJson(env, "floors", null), kvJson(env, "crypto", null)]);
  const ctx = { rates, usd_rub: crypto?.usd_rub > 0 ? crypto.usd_rub : null, now, floor: floors?.map?.[shortName(ev.name)] ?? null, estimate: null, emoji: await emojiMap(env, now).catch(() => null) };
  try {
    // The estimate needs sales of the same collection AND model (both tiers); callers that already loaded them pass them in.
    const rows = salesRows ?? (ev.model ? (await env.DB.prepare("SELECT gift_id,name,model,backdrop,symbol,price,at FROM sales WHERE name=? AND model=? AND at>? LIMIT 600")
      .bind(ev.name, ev.model, now - 14 * 86400e3).all()).results : []);
    const sales = rows.map((r) => (r.gift_id !== undefined ? { id: r.gift_id, name: r.name, model: r.model, backdrop: r.backdrop, symbol: r.symbol, price: r.price, at: r.at } : r));
    ctx.estimate = estimate({ ...ev, at: Math.max(ev.at ?? now, now) }, sales, now);
  } catch { /* the card is fine without an estimate */ }
  return ctx;
}

// Telegram's own gift page: https://t.me/nft/PlushPepe-727 (name without spaces and punctuation + number).
export function nftUrl(ev) {
  // Fragment ids look like "luckylocket-3005". Portals ids are random codes: never read a number out of them.
  const fromId = ev.market === "fragment" ? (String(ev.id ?? "").match(/-(\d+)$/) ?? [])[1] : "";
  const number = String(ev.number || fromId || "").replace(/\D/g, "");
  const base = String(ev.name ?? "").replace(/[^A-Za-z0-9]/g, "");
  return number && base ? `https://t.me/nft/${base}-${number}` : null;
}

// Sends the card as ONE message with Telegram's gift card (animated by Telegram) shown above the text.
// If the gift link cannot be built or Telegram refuses it, the same text goes out without the picture.
export async function deliver(env, chat, ev, { text, keyboard }) {
  const url = nftUrl(ev);
  if (url) {
    try {
      await sendPreview(env, chat, text, keyboard, url);
      return "preview";
    } catch (e) {
      if (e.code !== 400) throw e;
    }
  }
  await send(env, chat, text, keyboard);
  return "text";
}
