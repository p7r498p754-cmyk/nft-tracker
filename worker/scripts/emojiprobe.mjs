// Read-only: lists the custom emoji sets (short names) with the fields Telegram returns, to see what can be matched reliably.
const token = process.env.TELEGRAM_BOT_TOKEN;
for (const name of ["gifts_emoji_by_gifts_changes_bot", "st_icons_v2c_by_salesbot"]) {
  const r = await fetch(`https://api.telegram.org/bot${token}/getStickerSet?name=${name}`);
  const j = await r.json();
  if (!j.ok) { console.log("SET", name, "ERROR", j.description); continue; }
  const s = j.result;
  console.log("SET", name, "title:", s.title, "type:", s.sticker_type, "count:", s.stickers.length, "keys:", Object.keys(s).join(","));
  console.log("STICKER KEYS", Object.keys(s.stickers[0]).join(","));
  for (const [i, st] of s.stickers.entries()) console.log("ST", name.slice(0, 5), i, st.emoji, st.custom_emoji_id, st.file_unique_id, st.is_animated ? "tgs" : st.is_video ? "webm" : "static", JSON.stringify(st.keywords ?? ""), st.needs_repainting ? "repaint" : "");
}
