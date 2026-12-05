// Custom emoji for the «Подарок найден» card. IDs are never typed in by hand: they are read from Telegram (getStickerSet by the
// short set name) and matched by the sticker's file_unique_id, which was checked by eye against rendered sheets of the sets
// (scripts/emojisheet.py). Order inside a set is never used. Anything not listed here stays an ordinary emoji (🎁 for gifts).
import { kvJson, kvSetJson } from "./db.js";
import { tg } from "./telegram.js";

export const GIFT_SET = "gifts_emoji_by_gifts_changes_bot";
export const CURRENCY_SET = "st_icons_v2c_by_salesbot";

// Confirmed by sight: the sticker image is exactly this gift (or, for Stars, the only star in the currency set).
// GRAM: the set has two 💎; the blue round coin (the one used for the currency) is taken as the GRAM icon on the owner's request.
export const CONFIRMED = {
  gram: { set: CURRENCY_SET, unique: "AgADpiEAAiAgiFM" },
  star: { set: CURRENCY_SET, unique: "AgADayEAAkkpiVM" },
  gifts: {
    "Snoop Dogg": { set: GIFT_SET, unique: "AgADMnsAAjWTcEs" },
    "Snoop Cigar": { set: GIFT_SET, unique: "AgAD32wAAifweUs" },
    "Low Rider": { set: GIFT_SET, unique: "AgADHnoAAkSpeUs" },
  },
};

const TTL = 7 * 86400e3, RETRY = 3600e3;
let mem = null;

// -> { star?: id, gifts: { name: id } }, resolved from Telegram and cached (memory + kv); a failed lookup is remembered for an hour.
export async function emojiMap(env, now = Date.now()) {
  if (mem && now - mem.at < (mem.ok ? TTL : RETRY)) return mem;
  const saved = await kvJson(env, "emoji_map", null);
  if (saved && now - saved.at < (saved.ok ? TTL : RETRY)) return (mem = saved);
  const out = { at: now, ok: false, star: null, gram: null, gifts: {} };
  try {
    const sets = {};
    for (const name of [GIFT_SET, CURRENCY_SET]) {
      const s = await tg(env, "getStickerSet", { name });
      if (s?.sticker_type !== "custom_emoji") throw new Error("not a custom emoji set");
      sets[name] = new Map((s.stickers ?? []).filter((x) => x.custom_emoji_id).map((x) => [x.file_unique_id, String(x.custom_emoji_id)]));
    }
    out.star = sets[CURRENCY_SET].get(CONFIRMED.star.unique) ?? null;
    out.gram = sets[CURRENCY_SET].get(CONFIRMED.gram.unique) ?? null;
    for (const [n, c] of Object.entries(CONFIRMED.gifts)) { const id = sets[c.set].get(c.unique); if (id) out.gifts[n] = id; }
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
