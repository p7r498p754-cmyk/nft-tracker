// Builds gift_emoji_map.json from @GiftChanges' own data: api.changes.tg/emoji (gift id -> custom emoji id) joined with
// cdn.changes.tg/gifts/id-to-name.json (gift id -> collection name). Every id is then checked against getStickerSet.
import { writeFileSync, mkdirSync } from "node:fs";
const token = process.env.TELEGRAM_BOT_TOKEN, SET = "gifts_emoji_by_gifts_changes_bot";
const get = async (u) => { const r = await fetch(u); const t = await r.text(); console.log("GET", u, r.status, t.length); console.log("SAMPLE", t.slice(0, 400).replace(/\n/g, " ")); return JSON.parse(t); };
const emoji = await get("https://api.changes.tg/emoji");
const names = await get("https://cdn.changes.tg/gifts/id-to-name.json");
// Keep ids as strings: re-read the raw text of the emoji answer so big numbers are never rounded.
const raw = await (await fetch("https://api.changes.tg/emoji")).text();
const rawIds = new Map();
for (const m of raw.matchAll(/"?(\d{5,})"?\s*:\s*"?(\d{10,})"?/g)) rawIds.set(m[1], m[2]);
for (const m of raw.matchAll(/"(?:giftId|gift_id|id)"\s*:\s*"?(\d{5,})"?[^{}]*?"(?:emojiId|emoji_id|customEmojiId|custom_emoji_id|documentId)"\s*:\s*"?(\d{10,})"?/g)) rawIds.set(m[1], m[2]);
console.log("raw pairs parsed:", rawIds.size);
const set = await (await fetch(`https://api.telegram.org/bot${token}/getStickerSet?name=${SET}`)).json();
const inSet = new Set(set.result.stickers.map((s) => String(s.custom_emoji_id)));
console.log("set stickers:", inSet.size);
const nameOf = (id) => (Array.isArray(names) ? names.find((x) => String(x.id) === String(id))?.name : names[String(id)]);
const map = {}, skipped = [];
for (const [gid, eid] of rawIds) {
  const n = nameOf(gid);
  if (!n) { skipped.push(["noname", gid]); continue; }
  if (!inSet.has(eid)) { skipped.push(["notinset", n]); continue; }
  map[n] = eid;
}
mkdirSync("out", { recursive: true });
writeFileSync("out/gift_emoji_map.json", JSON.stringify(map, null, 1));
console.log("MATCHED", Object.keys(map).length, "skipped", skipped.length, JSON.stringify(skipped.slice(0, 20)));
