// Telegram Bot API over fetch. Errors carry the HTTP code so callers can tell
// "Telegram refused" (4xx, safe to skip) from "outcome unknown" (network).
export class TgError extends Error {
  constructor(message, code = null, retryAfter = null) {
    super(message);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

// Button icons are optional too: a 400 on a keyboard with icon_custom_emoji_id is retried without them.
const hasIcons = (p) => JSON.stringify(p?.reply_markup ?? "").includes("icon_custom_emoji_id");
const noIcons = (p) => ({ ...p, reply_markup: { inline_keyboard: p.reply_markup.inline_keyboard.map((r) =>
  r.map(({ icon_custom_emoji_id, ...b }) => b)) } });

export async function tg(env, method, payload = {}) {
  try {
    return await tgRaw(env, method, payload);
  } catch (e) {
    if (e instanceof TgError && e.code === 400 && hasIcons(payload)) return tgRaw(env, method, noIcons(payload));
    throw e;
  }
}

async function tgRaw(env, method, payload) {
  const environment = env.TELEGRAM_API_ENV ?? "production";
  if (!["production", "test"].includes(environment)) {
    throw new TgError("Invalid TELEGRAM_API_ENV");
  }
  const prefix = environment === "test" ? "test/" : "";
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${prefix}${method}`, {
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

// Custom emoji are optional: if Telegram refuses a message that has them (400), the same text goes out with ordinary emoji.
const plain = (text) => String(text).replace(/<tg-emoji emoji-id="\d+">([^<]*)<\/tg-emoji>/g, "$1");
async function noCustom(text, run) {
  try {
    return await run(text);
  } catch (e) {
    if (e instanceof TgError && e.code === 400 && plain(text) !== text) return run(plain(text));
    throw e;
  }
}

export const send = (env, chat, text, keyboard) => noCustom(text, (t) =>
  tg(env, "sendMessage", withKeyboard({
    chat_id: chat, text: t, parse_mode: "HTML", link_preview_options: { is_disabled: true },
  }, keyboard)));

// Text message with a link preview shown ABOVE the text (Telegram renders t.me/nft/... as the gift card).
export const sendPreview = (env, chat, text, keyboard, url) => noCustom(text, (t) =>
  tg(env, "sendMessage", withKeyboard({
    chat_id: chat, text: t, parse_mode: "HTML",
    link_preview_options: { url, show_above_text: true, prefer_large_media: true },
  }, keyboard)));

export const edit = (env, chat, messageId, text, keyboard) =>
  tg(env, "editMessageText", withKeyboard({
    chat_id: chat, message_id: messageId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true },
  }, keyboard));

export const answerCallback = (env, id, text = "") =>
  tg(env, "answerCallbackQuery", text ? { callback_query_id: id, text: text.slice(0, 190) } : { callback_query_id: id });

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
