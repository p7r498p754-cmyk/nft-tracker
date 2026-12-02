// The «🎯 Подарок найден» card: text, buttons and delivery (animated gift sticker + card, or photo fallback).
import { kvGet, kvSet, kvJson } from "./db.js";
import { estimate } from "./valuation.js";
import { esc, send, sendPhoto, sendPreview, sendSticker } from "./telegram.js";

export const MARKETS = { portals: "Portals", fragment: "Fragment", any: "Все маркеты", telegram: "Telegram Маркет" };
export const UNITS = { portals: "GRAM", fragment: "TON" };
export const DEFAULT_LINK = "https://t.me/portals/market?startapp=gift_{id}";
const MARKET_URL = "https://t.me/portals";
const LINK_HOSTS = new Set(["t.me", "telegram.me", "portal-market.com", "portals.tg"]);
const MAX_TGS = 64 * 1024;           // Telegram's limit for animated stickers

export const grouped = (n, digits = 0) => {
  const [i, f] = Number(n).toFixed(digits).split(".");
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (f && Number(f) ? "." + f.replace(/0+$/, "") : "");
};
const price = (p) => (p >= 100 ? grouped(p) : String(+Number(p).toFixed(2)));

// Approximate price in Telegram Stars from the StarPrice exchange rates (RUB per GRAM and per star).
export function stars(value, rates) {
  const g = Number(rates?.gram_rub), s = Number(rates?.star_rub);
  return g > 0 && s > 0 ? (value * g) / s : null;
}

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
  const unit = UNITS[ev.market] ?? "GRAM";
  const st = stars(ev.price, ctx.rates);
  const r = ev.rarity ?? {};
  const attr = (icon, label, value, rar) => `${icon} ${label}: <b>${esc(value || "—")}</b>${rar ? ` · ${rar}%` : ""}`;
  const lines = [
    "🎯 <b>Подарок найден</b>",
    `<b>${esc(ev.name)}</b>${ev.number ? ` #${esc(ev.number)}` : ""}`,
    `💰 <b>${price(ev.price)} ${unit}</b>${st ? ` (≈${grouped(st)} ⭐)` : ""}`,
    "",
    attr("🎨", "Фон", ev.backdrop, r.backdrop),
    attr("🧩", "Модель", ev.model, r.model),
    attr("🔹", "Узор", ev.symbol, r.symbol),
  ];
  const extra = [];
  if (ctx.floor > 0) extra.push(`📊 Мин. цена коллекции: ${price(ctx.floor)} ${unit} (${diff(ev.price, ctx.floor)})`);
  if (ctx.estimate?.value > 0) extra.push(`💡 Оценка по ${ctx.estimate.sales} продажам: ${price(ctx.estimate.value)} ${unit} (${diff(ev.price, ctx.estimate.value)})`);
  if (extra.length) lines.push("", ...extra);
  const when = ctx.now && ev.at && ev.market === "portals" ? ` · 🕒 ${ago(ev.at, ctx.now)}` : "";
  lines.push("", `🏪 ${MARKETS[ev.market] ?? esc(ev.market)}${when}`);
  return lines.join("\n");
}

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

export const cardKeyboard = (ev, template = DEFAULT_LINK) => [
  [{ text: `Открыть на ${MARKETS[ev.market] ?? "маркете"} ↗`, url: lotUrl(ev, template) }],
  [{ text: "⚙️ Фильтры", callback_data: "c:filters" }, { text: "⏸ Пауза 1 ч", callback_data: "c:pause" }],
];

// "plushpepe-727" for a gift, from its id (Fragment) or its picture URL (Portals pictures live on nft.fragment.com).
export function giftSlug(ev) {
  if (ev.market === "fragment" && /^[a-z0-9_]+-\d+$/i.test(ev.id ?? "")) return ev.id.toLowerCase();
  const m = String(ev.photo ?? "").match(/^https:\/\/nft\.fragment\.com\/gift\/([a-z0-9_]+-\d+)\./i);
  return m ? m[1].toLowerCase() : null;
}

// Context shown on the card: exchange rates, collection floor and an estimate from recorded sales.
export async function context(env, ev, now) {
  const [rates, floors] = await Promise.all([kvJson(env, "rates", null), kvJson(env, "floors", null)]);
  const ctx = { rates, now, floor: floors?.map?.[shortName(ev.name)] ?? null, estimate: null };
  try {
    const rows = (await env.DB.prepare("SELECT gift_id,name,model,backdrop,symbol,price,at FROM sales WHERE name=? AND at>? LIMIT 2000")
      .bind(ev.name, now - 14 * 86400e3).all()).results;
    const sales = rows.map((r) => ({ id: r.gift_id, name: r.name, model: r.model, backdrop: r.backdrop, symbol: r.symbol, price: r.price, at: r.at }));
    ctx.estimate = estimate({ ...ev, at: Math.max(ev.at ?? now, now) }, sales, now);
  } catch { /* the card is fine without an estimate */ }
  return ctx;
}

// Animated gift above the card. Returns true if the sticker was shown. Never throws.
async function animation(env, chat, slug) {
  try {
    const cached = await kvGet(env, "tgs:" + slug, "");
    if (cached) {
      try { await sendSticker(env, chat, cached); return true; } catch { /* file id expired: upload again */ }
    }
    const res = await fetch(`https://nft.fragment.com/gift/${slug}.tgs`);
    if (!res.ok) return false;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_TGS || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return false;   // gzip = .tgs
    const msg = await sendSticker(env, chat, bytes);
    const fileId = msg?.sticker?.file_id;
    if (fileId) await kvSet(env, "tgs:" + slug, fileId);
    return true;
  } catch {
    return false;
  }
}

export const MEDIA = { sticker: "🎞 Стикер над карточкой", preview: "🪟 Превью Telegram в сообщении", photo: "🖼 Фото" };

// Telegram's own gift page: https://t.me/nft/PlushPepe-727 (name without spaces and punctuation + number).
export function nftUrl(ev) {
  const number = String(ev.number || ((ev.id ?? "").match(/-(\d+)$/) ?? [])[1] || "").replace(/\D/g, "");
  const base = String(ev.name ?? "").replace(/[^A-Za-z0-9]/g, "");
  return number && base ? `https://t.me/nft/${base}-${number}` : null;
}

// Sends the card. Throws only if the card itself (the important part) could not be sent.
// media: "sticker" (animated gift above), "preview" (Telegram's gift card attached to the message), "photo".
export async function deliver(env, chat, ev, { text, keyboard, media = "sticker" }) {
  if (media === "preview") {
    const url = nftUrl(ev);
    if (url) {
      try {
        await sendPreview(env, chat, text, keyboard, url);
        return "preview";
      } catch (e) {
        if (e.code !== 400) throw e;
      }
    }
  }
  const slug = media === "sticker" ? giftSlug(ev) : null;
  if (slug && await animation(env, chat, slug)) {
    await send(env, chat, text, keyboard);
    return "animation";
  }
  if (ev.photo) {
    try {
      await sendPhoto(env, chat, ev.photo, text, keyboard);
      return "photo";
    } catch (e) {
      if (e.code !== 400) throw e;
    }
  }
  await send(env, chat, text, keyboard);
  return "text";
}

// Old setting "animation" (1/0) is still honoured until the owner picks a mode.
export async function mediaMode(env) {
  const m = await kvGet(env, "media", "");
  if (MEDIA[m]) return m;
  return (await kvGet(env, "animation", "1")) === "1" ? "sticker" : "photo";
}
