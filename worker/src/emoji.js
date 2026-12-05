// Custom emoji for the «Подарок найден» card. IDs are never typed in by hand: they are read from Telegram (getStickerSet by the
// short set name) and matched by the sticker's file_unique_id, which was checked by eye against rendered sheets of the sets
// (scripts/emojisheet.py). Order inside a set is never used. Anything not listed here stays an ordinary emoji (🎁 for gifts).
import { kvJson, kvSetJson } from "./db.js";
import { tg } from "./telegram.js";
import GIFT_MAP from "./gift_emoji_map.json" with { type: "json" };

export const GIFT_SET = "gifts_emoji_by_gifts_changes_bot";
export const CURRENCY_SET = "st_icons_v2c_by_salesbot";

// Collection -> custom emoji id comes from the set creators (@GiftChanges: api.changes.tg/emoji joined with cdn.changes.tg/gifts/id-to-name.json
// by gift id, see scripts/emojimap.mjs) and lives in gift_emoji_map.json as strings. At run time each id is verified against getStickerSet;
// nothing is matched by order, by picture or by Unicode character. A collection without a verified id is shown without an icon. the sticker image is exactly this gift (or, for Stars, the only star in the currency set).
// GRAM: the set has two 💎; the blue round coin (the one used for the currency) is taken as the GRAM icon on the owner's request.
export const CONFIRMED = {
  gram: { set: CURRENCY_SET, unique: "AgADpiEAAiAgiFM" },
  star: { set: CURRENCY_SET, unique: "AgADayEAAkkpiVM" },
};

// Cache signature: changes whenever the confirmed list changes, so an older cached answer is never reused for a new list.
const SIG = JSON.stringify(CONFIRMED) + Object.keys(GIFT_MAP).length + JSON.stringify(Object.values(GIFT_MAP).slice(0, 5));
const fresh = (m, now) => m && m.sig === SIG && now - m.at < (m.ok ? TTL : RETRY);
const TTL = 7 * 86400e3, RETRY = 3600e3;
let mem = null;

// -> { star?: id, gifts: { name: id } }, resolved from Telegram and cached (memory + kv); a failed lookup is remembered for an hour.
export async function emojiMap(env, now = Date.now()) {
  if (fresh(mem, now)) return mem;
  const saved = await kvJson(env, "emoji_map", null);
  if (fresh(saved, now)) return (mem = saved);
  const out = { at: now, sig: SIG, ok: false, star: null, gram: null, gifts: {} };
  try {
    const sets = {};
    for (const name of [GIFT_SET, CURRENCY_SET]) {
      const s = await tg(env, "getStickerSet", { name });
      if (s?.sticker_type !== "custom_emoji") throw new Error("not a custom emoji set");
      sets[name] = new Map((s.stickers ?? []).filter((x) => x.custom_emoji_id).map((x) => [x.file_unique_id, String(x.custom_emoji_id)]));
    }
    out.star = sets[CURRENCY_SET].get(CONFIRMED.star.unique) ?? null;
    out.gram = sets[CURRENCY_SET].get(CONFIRMED.gram.unique) ?? null;
    const ids = new Set(sets[GIFT_SET].values());
    for (const [n, id] of Object.entries(GIFT_MAP)) if (ids.has(String(id))) out.gifts[n] = String(id);
    out.ok = true;
  } catch { /* ordinary emoji will be used */ }
  mem = out;
  await kvSetJson(env, "emoji_map", out).catch(() => {});
  return out;
}
export const resetEmojiCache = () => { mem = null; };

const tag = (id, fallback) => (id && /^\d+$/.test(id) ? `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>` : fallback);
export const giftIcon = (map, name) => tag(map?.gifts?.[name], "🎁");
export const gramIcon = (map) => tag(map?.gram, "💎");
export const starIcon = (map) => tag(map?.star, "⭐");
// Ordinary-emoji version of a message (used when Telegram refuses custom emoji).
export const stripEmoji = (text) => String(text).replace(/<tg-emoji emoji-id="\d+">([^<]*)<\/tg-emoji>/g, "$1");
export const hasEmoji = (text) => String(text).includes("<tg-emoji");

// Id for a collection button (InlineKeyboardButton.icon_custom_emoji_id); null when the icon is not confirmed.
const key = (n) => String(n ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function giftIconId(map, name) {
  const k = key(name);
  for (const [n, id] of Object.entries(map?.gifts ?? {})) if (key(n) === k && /^\d+$/.test(id)) return id;
  return null;
}
