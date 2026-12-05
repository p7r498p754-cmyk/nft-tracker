// Sends the owner ONE test message with an icon button and prints Telegram's verdict (error text only, no ids of people).
const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.OWNER_CHAT_ID;
const set = await (await fetch(`https://api.telegram.org/bot${token}/getStickerSet?name=gifts_emoji_by_gifts_changes_bot`)).json();
const st = set.result.stickers.find((s) => s.file_unique_id === "AgADMnsAAjWTcEs");   // Snoop Dogg
console.log("sticker found:", !!st, "id length:", String(st?.custom_emoji_id).length);
const me = await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json();
console.log("getMe keys:", Object.keys(me.result).join(","));
const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id: chat, text: "Проверка иконки на кнопке (можно удалить)",
    reply_markup: { inline_keyboard: [[{ text: "Snoop Dogg", callback_data: "noop", icon_custom_emoji_id: st.custom_emoji_id }]] } }) });
const j = await r.json();
console.log("sendMessage with icon:", r.status, j.ok ? "OK" : j.description);
if (j.ok) console.log("reply_markup returned:", JSON.stringify(j.result.reply_markup).replace(/\d{10,}/g, "<id>"));
