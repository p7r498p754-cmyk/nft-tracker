// Custom emoji for the «Подарок найден» card. IDs are never typed in by hand: they are read from Telegram (getStickerSet by the
// short set name) and matched by the sticker's file_unique_id, which was checked by eye against rendered sheets of the sets
// (scripts/emojisheet.py). Order inside a set is never used. Anything not listed here stays an ordinary emoji (🎁 for gifts).
import { kvJson, kvSetJson } from "./db.js";
import { tg } from "./telegram.js";

export const GIFT_SET = "gifts_emoji_by_gifts_changes_bot";
export const CURRENCY_SET = "st_icons_v2c_by_salesbot";

// Confirmed by sight (contact sheets of the set, scripts/emojisheet.py; only unmistakable pictures are listed): the sticker image is exactly this gift (or, for Stars, the only star in the currency set).
// GRAM: the set has two 💎; the blue round coin (the one used for the currency) is taken as the GRAM icon on the owner's request.
export const CONFIRMED = {
  gram: { set: CURRENCY_SET, unique: "AgADpiEAAiAgiFM" },
  star: { set: CURRENCY_SET, unique: "AgADayEAAkkpiVM" },
  gifts: {
    // Best guesses on the owner's request (2026-12-05): corrected when the owner reports a mismatch.
    "B-Day Candle": { set: GIFT_SET, unique: "AgADYlQAAr3kUUk" },
    "Gem Signet": { set: GIFT_SET, unique: "AgADYF4AAj4cSEk" },
    "Homemade Cake": { set: GIFT_SET, unique: "AgADnVwAAl6bSEk" },
    "Love Candle": { set: GIFT_SET, unique: "AgAD32gAAuGbEUo" },
    "Lunar Snake": { set: GIFT_SET, unique: "AgADJmUAApP8qEs" },
    "Pet Snake": { set: GIFT_SET, unique: "AgADA2MAAn_dmEs" },
    "Lush Bouquet": { set: GIFT_SET, unique: "AgADl1cAAkcUSUk" },
    "Pretty Posy": { set: GIFT_SET, unique: "AgADv2wAAqvdcUo" },
    "Mirage Lamp": { set: GIFT_SET, unique: "AgAD5FsAAmBhcEo" },
    "Myth Mask": { set: GIFT_SET, unique: "AgADaIQAAu3wMEg" },
    "Restless Jar": { set: GIFT_SET, unique: "AgADnmUAAiYWcEo" },
    "Sleigh Bell": { set: GIFT_SET, unique: "AgADhVwAAj0BUEs" },
    "Stellar Rocket": { set: GIFT_SET, unique: "AgAD9lAAAsBFUUk" },
    "Swag Bag": { set: GIFT_SET, unique: "AgADVWUAAsjLWEo" },
    "Top Hat": { set: GIFT_SET, unique: "AgADJ2QAAlBiWUo" },
    "Vice Cream": { set: GIFT_SET, unique: "AgAD33IAAssN4Uk" },
    "Whip Cupcake": { set: GIFT_SET, unique: "AgADXXIAAngtcUo" },
    "Happy Brownie": { set: GIFT_SET, unique: "AgADwV4AApbCEUo" },
    "Jelly Bunny": { set: GIFT_SET, unique: "AgADiJYAAnTi2Eo" },
    "Joyful Bundle": { set: GIFT_SET, unique: "AgADR1sAAsSDSEk" },
    "Loot Bag": { set: GIFT_SET, unique: "AgADOYIAAjOicEs" },
    "Lucky Locket": { set: GIFT_SET, unique: "AgADfmMAAnMfeEo" },
    "Mood Pack": { set: GIFT_SET, unique: "AgADIW8AAuXZcEo" },
    "Faith Amulet": { set: GIFT_SET, unique: "AgADWnYAApgKUEs" },
    "Resistance Dog": { set: GIFT_SET, unique: "AgAD64UAAvsbSEs" },
    "Ice Cream": { set: GIFT_SET, unique: "AgADz3sAAhTm4Ek" },
    "Electric Skull": { set: GIFT_SET, unique: "AgADzGIAAtx_SUk" },
    "Chill Flame": { set: GIFT_SET, unique: "AgADdX4AAsrVQEs" },
    "Algorithm Cup": { set: GIFT_SET, unique: "AgADx5wAAjoL-Us" },
    "Crystal Ball": { set: GIFT_SET, unique: "AgADT18AAp0XSEk" },
    "Intelligence Cup": { set: GIFT_SET, unique: "AgADrMUAAj466Us" },
    "Snake Box": { set: GIFT_SET, unique: "AgAD_2UAArsWmUs" },
    "Rare Bird": { set: GIFT_SET, unique: "AgADVH0AAkSzQUs" },
    "Magic Potion": { set: GIFT_SET, unique: "AgADG1UAAqk7UUk" },
    "Eternal Candle": { set: GIFT_SET, unique: "AgAD-GQAAi64SUk" },
    "Hoarse Horse": { set: GIFT_SET, unique: "AgADYpwAAqbuqEo" },
    "UFC Strike": { set: GIFT_SET, unique: "AgADW5AAAgb-qUk" },
    "Khabib's Papakha": { set: GIFT_SET, unique: "AgAD4o4AAvzSEUk" },
    "Timeless Book": { set: GIFT_SET, unique: "AgADo4cAAu7EsUk" },
    "Fine Pen": { set: GIFT_SET, unique: "AgADyoUAAmZioUk" },
    "Pool Float": { set: GIFT_SET, unique: "AgADinoAAk_D8Ug" },
    "Surge Board": { set: GIFT_SET, unique: "AgADynwAAvFZ8Eg" },
    "Durov's Glasses": { set: GIFT_SET, unique: "AgADTIQAAg6I8Eg" },
    "Westside Sign": { set: GIFT_SET, unique: "AgADQYMAAuJoeEs" },
    "Liberty Figure": { set: GIFT_SET, unique: "AgADQ3QAAtd1SUs" },
    "Bling Binky": { set: GIFT_SET, unique: "AgADV3oAAjqq6Uk" },
    "Victory Medal": { set: GIFT_SET, unique: "AgADInoAAnuW6Eg" },
    "Easter Egg": { set: GIFT_SET, unique: "AgADjXYAAiEBIUg" },
    "Spring Basket": { set: GIFT_SET, unique: "AgADPm8AAgi0IUg" },
    "Artisan Brick": { set: GIFT_SET, unique: "AgADHmkAAhm-WUs" },
    "Jolly Chimp": { set: GIFT_SET, unique: "AgADfX0AAnwRWUs" },
    "Clover Pin": { set: GIFT_SET, unique: "AgADz2cAAqGXuEo" },
    "Money Pot": { set: GIFT_SET, unique: "AgADcGIAAiPAwEo" },
    "Mousse Cake": { set: GIFT_SET, unique: "AgADsmMAAj1rcUo" },
    "Input Key": { set: GIFT_SET, unique: "AgADTHMAAlfUcEo" },
    "Bonded Ring": { set: GIFT_SET, unique: "AgADtnEAAvG0cEo" },
    "Valentine Box": { set: GIFT_SET, unique: "AgADsXQAAhUZcUo" },
    "Sky Stilettos": { set: GIFT_SET, unique: "AgADgHEAAjfrcUo" },
    "Cupid Charm": { set: GIFT_SET, unique: "AgADjXUAAtmUcEo" },
    "Big Year": { set: GIFT_SET, unique: "AgAD_GgAAn2vqUs" },
    "Hanging Star": { set: GIFT_SET, unique: "AgADx10AAoPdGEo" },
    "Durov's Cap": { set: GIFT_SET, unique: "AgADaFwAAk7xGUo" },
    "Lol Pop": { set: GIFT_SET, unique: "AgADGV8AAlH5SEk" },
    "Diamond Ring": { set: GIFT_SET, unique: "AgADaWEAAqOkSEk" },
    "Low Rider": { set: GIFT_SET, unique: "AgADHnoAAkSpeUs" },
    "Snoop Cigar": { set: GIFT_SET, unique: "AgAD32wAAifweUs" },
    "Snoop Dogg": { set: GIFT_SET, unique: "AgADMnsAAjWTcEs" },
    "Jack-in-the-Box": { set: GIFT_SET, unique: "AgADnmMAApi0YUs" },
    "Instant Ramen": { set: GIFT_SET, unique: "AgADIngAAjFfWEs" },
    "Moon Pendant": { set: GIFT_SET, unique: "AgADYXcAAqRVQUs" },
    "Neko Helmet": { set: GIFT_SET, unique: "AgADfGwAAqvHcUo" },
    "Ionic Dryer": { set: GIFT_SET, unique: "AgAD9GQAAl-5cEo" },
    "Mighty Arm": { set: GIFT_SET, unique: "AgADS3kAAsKXcUo" },
    "Heroic Helmet": { set: GIFT_SET, unique: "AgADeWEAAmVeeEo" },
    "Bow Tie": { set: GIFT_SET, unique: "AgADsnMAAhqOcUo" },
    "Light Sword": { set: GIFT_SET, unique: "AgADf2YAApb7cEo" },
    "Fresh Socks": { set: GIFT_SET, unique: "AgADNG8AAkiAcUo" },
    "Nail Bracelet": { set: GIFT_SET, unique: "AgAD5GkAAj-lcUo" },
    "Love Potion": { set: GIFT_SET, unique: "AgADdGgAAvIDWUo" },
    "Heart Locket": { set: GIFT_SET, unique: "AgAD-GAAAvXIcEo" },
    "Tama Gadget": { set: GIFT_SET, unique: "AgADPlkAAlvcmEs" },
    "Candy Cane": { set: GIFT_SET, unique: "AgADhmEAAkRUUUs" },
    "Xmas Stocking": { set: GIFT_SET, unique: "AgADpWcAAurjUUs" },
    "Cookie Heart": { set: GIFT_SET, unique: "AgADZ2QAAksMUUs" },
    "Party Sparkler": { set: GIFT_SET, unique: "AgADR1kAAiWAUEs" },
    "Holiday Drink": { set: GIFT_SET, unique: "AgADxmYAAovDUUs" },
    "Ginger Cookie": { set: GIFT_SET, unique: "AgADZV0AAt2PCUs" },
    "Winter Wreath": { set: GIFT_SET, unique: "AgAD9FYAAj0TCEs" },
    "Santa Hat": { set: GIFT_SET, unique: "AgADI2wAAtxnAUs" },
    "Snow Globe": { set: GIFT_SET, unique: "AgADdV4AAkT-CUs" },
    "Snow Mittens": { set: GIFT_SET, unique: "AgADHnMAAsP3AAFL" },
    "Jingle Bells": { set: GIFT_SET, unique: "AgAD3V4AAujkCEs" },
    "Jester Hat": { set: GIFT_SET, unique: "AgADf24AAj8SYEo" },
    "Star Notepad": { set: GIFT_SET, unique: "AgAD4m0AArsTWEo" },
    "Bunny Muffin": { set: GIFT_SET, unique: "AgAD9GQAAg0fYEo" },
    "Swiss Watch": { set: GIFT_SET, unique: "AgADRGUAAqfVWEo" },
    "Signet Ring": { set: GIFT_SET, unique: "AgAD8loAAiLHYEo" },
    "Genie Lamp": { set: GIFT_SET, unique: "AgADx2cAApvfWUo" },
    "Astral Shard": { set: GIFT_SET, unique: "AgADrF0AAr57WUo" },
    "Precious Peach": { set: GIFT_SET, unique: "AgADNGAAAnlKWUo" },
    "Plush Pepe": { set: GIFT_SET, unique: "AgADpWAAAh80YUo" },
    "Spiced Wine": { set: GIFT_SET, unique: "AgADZmEAAn3pEUo" },
    "Perfume Bottle": { set: GIFT_SET, unique: "AgADLlAAAnqOGEo" },
    "Mini Oscar": { set: GIFT_SET, unique: "AgADXloAAm7QoUk" },
    "Eternal Rose": { set: GIFT_SET, unique: "AgADJVYAApgBoUk" },
    "Berry Box": { set: GIFT_SET, unique: "AgADyFAAAtTcoUk" },
    "Vintage Cigar": { set: GIFT_SET, unique: "AgADYVMAAodTUEk" },
    "Record Player": { set: GIFT_SET, unique: "AgADg2gAAhUCUEk" },
    "Kissed Frog": { set: GIFT_SET, unique: "AgADvmUAAo_WSUk" },
    "Hypno Lollipop": { set: GIFT_SET, unique: "AgADBVMAAnqAUUk" },
    "Hex Pot": { set: GIFT_SET, unique: "AgADal0AAqprSEk" },
    "Evil Eye": { set: GIFT_SET, unique: "AgADCnAAAnh7SEk" },
    "Ion Gem": { set: GIFT_SET, unique: "AgADvmMAAgJhSUk" },
    "Sharp Tongue": { set: GIFT_SET, unique: "AgAD7GYAAjclSEk" },
    "Mad Pumpkin": { set: GIFT_SET, unique: "AgADi1IAAttPUEk" },
    "Trapped Heart": { set: GIFT_SET, unique: "AgADH14AArrfUEk" },
    "Skull Flower": { set: GIFT_SET, unique: "AgAD_FIAAraCUUk" },
    "Flying Broom": { set: GIFT_SET, unique: "AgADJWUAArt4SEk" },
    "Voodoo Doll": { set: GIFT_SET, unique: "AgADz1QAAj8hUEk" },
    "Scared Cat": { set: GIFT_SET, unique: "AgADOlkAAlW0UUk" },
    "Witch Hat": { set: GIFT_SET, unique: "AgADOGYAApclSUk" },
    "Spy Agaric": { set: GIFT_SET, unique: "AgADaU0AAl9nUUk" },
    "Toy Bear": { set: GIFT_SET, unique: "AgADomAAAvRzSEk" },
    "Sakura Flower": { set: GIFT_SET, unique: "AgADm2AAAjoLSUk" },
  },
};

// Cache signature: changes whenever the confirmed list changes, so an older cached answer is never reused for a new list.
const SIG = JSON.stringify(CONFIRMED);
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

// Id for a collection button (InlineKeyboardButton.icon_custom_emoji_id); null when the icon is not confirmed.
const key = (n) => String(n ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function giftIconId(map, name) {
  const k = key(name);
  for (const [n, id] of Object.entries(map?.gifts ?? {})) if (key(n) === k && /^\d+$/.test(id)) return id;
  return null;
}
