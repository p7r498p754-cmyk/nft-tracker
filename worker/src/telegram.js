// Telegram Bot API over fetch. Errors carry the HTTP code so callers can tell
// "Telegram refused" (4xx, safe to skip) from "outcome unknown" (network).
export class TgError extends Error {
  constructor(message, code = null, retryAfter = null) {
    super(message);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export async function tg(env, method, payload = {}) {
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new TgError(`Telegram ${method}: сеть недоступна`);
  }
  let body = null;
  try {
    body = await res.json();
  } catch { /* handled below */ }
  if (!res.ok || !body || body.ok !== true) {
    const desc = body && body.description ? String(body.description).slice(0, 200) : `HTTP ${res.status}`;
    throw new TgError(`Telegram ${method}: ${desc}`, res.status, body?.parameters?.retry_after ?? null);
  }
  return body.result;
}

const withKeyboard = (payload, keyboard) =>
  keyboard && keyboard.length ? { ...payload, reply_markup: { inline_keyboard: keyboard } } : payload;

export const send = (env, chat, text, keyboard) =>
  tg(env, "sendMessage", withKeyboard({
    chat_id: chat, text, parse_mode: "HTML", link_preview_options: { is_disabled: true },
  }, keyboard));

// Text message with a link preview shown ABOVE the text (Telegram renders t.me/nft/... as the gift card).
export const sendPreview = (env, chat, text, keyboard, url) =>
  tg(env, "sendMessage", withKeyboard({
    chat_id: chat, text, parse_mode: "HTML",
    link_preview_options: { url, show_above_text: true, prefer_large_media: true },
  }, keyboard));

export const sendPhoto = (env, chat, photo, caption, keyboard) =>
  tg(env, "sendPhoto", withKeyboard({ chat_id: chat, photo, caption, parse_mode: "HTML" }, keyboard));

export const edit = (env, chat, messageId, text, keyboard) =>
  tg(env, "editMessageText", withKeyboard({
    chat_id: chat, message_id: messageId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true },
  }, keyboard));

export const answerCallback = (env, id, text = "") =>
  tg(env, "answerCallbackQuery", text ? { callback_query_id: id, text: text.slice(0, 190) } : { callback_query_id: id });

// Animated sticker: upload .tgs bytes (Telegram only accepts animated stickers as uploads), or resend by file_id.
export async function sendSticker(env, chat, sticker) {
  if (typeof sticker === "string") return tg(env, "sendSticker", { chat_id: chat, sticker });
  const form = new FormData();
  form.append("chat_id", String(chat));
  form.append("sticker", new Blob([sticker], { type: "application/x-tgsticker" }), "gift.tgs");
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendSticker`, { method: "POST", body: form });
  } catch {
    throw new TgError("Telegram sendSticker: сеть недоступна");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.ok !== true) {
    throw new TgError(`Telegram sendSticker: ${body?.description ?? `HTTP ${res.status}`}`, res.status, body?.parameters?.retry_after ?? null);
  }
  return body.result;
}

// Edit if possible; fall back to a new message when the old one cannot be edited.
export async function reply(env, chat, messageId, text, keyboard) {
  if (messageId != null) {
    try {
      await edit(env, chat, messageId, text, keyboard);
      return;
    } catch (e) {
      if (e.code !== 400) throw e;
      if (/not modified/i.test(e.message)) return;
    }
  }
  await send(env, chat, text, keyboard);
}

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
