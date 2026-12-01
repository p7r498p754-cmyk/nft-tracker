// Telegram update handling: commands and buttons. Owner-only, like the Python bot.
import { kvGet, kvSet, kvJson, ensureSchema } from "./db.js";
import * as watch from "./watch.js";
import { answerCallback, esc, reply, send, TgError } from "./telegram.js";

const MENU = [
  [{ text: "🎯 Фильтры", callback_data: "watch:menu" }],
  [{ text: "📊 Статус", callback_data: "menu:status" }, { text: "❓ Справка", callback_data: "menu:help" }],
  [{ text: "🔕 Выключить", callback_data: "menu:stop" }, { text: "🔔 Включить", callback_data: "menu:start" }],
];
const BACK = [[{ text: "⬅️ Меню", callback_data: "menu:main" }]];

export const COMMANDS = [
  ["start", "Включить уведомления и открыть меню"],
  ["watch", "Фильтры: какие подарки присылать"],
  ["example", "Показать пример уведомления: /example Pet Snake"],
  ["link", "Формат ссылки на лот Portals"],
  ["status", "Проверить мониторинг"],
  ["stop", "Выключить уведомления"],
  ["help", "Справка"],
  ["id", "Узнать свой Telegram ID"],
].map(([command, description]) => ({ command, description }));

const HELP = "<b>NFT Tracker</b> — бесплатный бот. Присылает «🎯 Подарок найден», когда на Portals выставлен лот " +
  "под ваш фильтр.\n\n/watch — фильтры: коллекция, модель, фон, узор, цена, скидка\n/status — состояние\n" +
  "/example Pet Snake — показать, как выглядит уведомление\n/stop и /start — выключить и включить уведомления\n/id — ваш Telegram ID\n\n" +
  "Бот ничего не покупает и не просит ключи или пароли. Оценка по скидке не гарантирует прибыль.";

async function status(env, now) {
  const meta = await kvJson(env, "cycle", {});
  const filters = await watch.filters(env);
  const sales = (await env.DB.prepare("SELECT count(*) AS n FROM sales").first()).n;
  const mins = meta.ok_at ? Math.max(0, Math.floor((now - meta.ok_at) / 60e3)) : null;
  const lines = ["<b>NFT Tracker</b> · Cloudflare",
    `Уведомления: ${(await kvGet(env, "active", "1")) === "1" ? "включены" : "выключены"}`,
    `Фильтров: ${filters.length}`,
    `Последняя проверка: ${mins === null ? "ещё не было успешной" : `${mins} мин назад (${meta.listings} объявл., ${meta.sent} отправлено)`}`,
    `Продаж в истории оценки: ${sales}`];
  const cat = watch.catalogOf(env);
  lines.push(cat.collections?.length
    ? `Каталог: ${cat.collections.length} коллекций, ${cat.allBackdrops.length} фонов, узоров для ${Object.keys(cat.symbols).length} коллекций (от ${String(cat.at).slice(0, 10)})`
    : "Каталог ещё не загружен: в кнопках только то, что бот увидел на рынке.");
  if (meta.error) lines.push(`⚠️ Последняя ошибка (${meta.failures} подряд): ${esc(meta.error)}`);
  const fr = await kvJson(env, "fragment", null);
  if (fr) lines.push(fr.error ? `⚠️ Fragment (${fr.failures} ошибок подряд): ${esc(fr.error)}`
    : `Fragment: проверено ${fr.listings} лотов, ${Math.max(0, Math.floor((now - fr.ok_at) / 60e3))} мин назад`);
  return lines.join("\n");
}

async function screen(env, action, now) {
  if (action === "status") return [await status(env, now), BACK];
  if (action === "help") return [HELP, BACK];
  if (action === "stop") { await kvSet(env, "active", "0"); return ["🔕 Уведомления выключены. Нажмите «Включить» или отправьте /start.", MENU]; }
  if (action === "start") { await kvSet(env, "active", "1"); return ["💎 <b>NFT Tracker</b> включён. Настройте фильтры: /watch", MENU]; }
  return ["Главное меню:", MENU];
}

export async function handleUpdate(env, update, now = Date.now()) {
  await ensureSchema(env);
  const owner = Number(env.OWNER_CHAT_ID);
  const cb = update.callback_query;
  if (cb) {
    const chat = cb.message?.chat?.id;
    const messageId = cb.message?.message_id;
    const data = String(cb.data ?? "").slice(0, 64);
    const ack = answerCallback(env, String(cb.id ?? "")).catch(() => {});
    if (!Number.isInteger(chat) || chat !== owner || cb.from?.id !== chat) { await ack; return; }
    await Promise.all([ack, handleCallback(env, chat, messageId, data, now)]);
    return;
  }
  const msg = update.message;
  if (!msg || msg.chat?.type !== "private" || !Number.isInteger(msg.chat?.id)) return;
  const chat = msg.chat.id;
  if (msg.from?.id !== chat) return;
  const text = String(msg.text ?? "");
  const command = text.split(" ")[0].split("@")[0].toLowerCase();
  if (command === "/id") {
    await send(env, chat, `Ваш Telegram ID: <code>${chat}</code>`);
    return;
  }
  if (chat !== owner) {
    if (text) await send(env, chat, "🔒 NFT Tracker сейчас работает в закрытом режиме.");
    return;
  }
  if (command === "/link") {
    const arg = text.slice(command.length).trim();
    if (!arg) {
      await send(env, chat, `Ссылка на лот Portals сейчас: <code>${esc(await watch.linkTemplate(env))}</code>\n\n` +
        "Если кнопка «Открыть на Portals» открывает не сам лот, пришлите <code>/link ссылка</code>, где вместо идентификатора лота стоит {id}. " +
        "Например: <code>/link https://t.me/portals/market?startapp=gift_{id}</code>\n<code>/link reset</code> — вернуть стандартную.");
    } else if (arg.toLowerCase() === "reset") {
      await kvSet(env, "link_template", "");
      await send(env, chat, "Вернул стандартную ссылку на лот.");
    } else {
      const problem = watch.validateTemplate(arg);
      if (problem) await send(env, chat, "⚠️ " + esc(problem));
      else { await kvSet(env, "link_template", arg); await send(env, chat, "✅ Сохранил. Проверьте кнопку на примере: /example"); }
    }
    return;
  }
  if (command === "/example") {
    const name = await watch.exampleName(env, text.slice(command.length).trim());
    await watch.example(env, name, chat);
    return;
  }
  if (command === "/watch") {
    const args = text.slice(command.length).trim().slice(0, 300);
    if (args) await send(env, chat, await watch.add(env, args), [[{ text: "🎯 Мои фильтры", callback_data: "watch:menu" }]]);
    else await send(env, chat, ...(await watch.menu(env)));
    return;
  }
  const action = { "/start": "start", "/stop": "stop", "/status": "status", "/help": "help" }[command];
  if (action) await send(env, chat, ...(await screen(env, action, now)));
  else if (text) await send(env, chat, "Выберите действие в меню или отправьте /help.", MENU);
}

async function handleCallback(env, chat, messageId, data, now) {
  if (data.startsWith("wf:")) {
    const out = await watch.onCallback(env, data);
    if (out) await reply(env, chat, messageId, out[0], out[1]);
    return;
  }
  if (data === "watch:example") {
    await watch.example(env, await watch.exampleName(env, ""), chat);
    return;
  }
  if (data === "watch:menu") {
    await send(env, chat, ...(await watch.menu(env)));   // the button may sit under a photo card
    return;
  }
  if (data.startsWith("watch:del:")) {
    await watch.remove(env, data.split(":")[2].slice(0, 16));
    const [text, kb] = await watch.menu(env);
    await reply(env, chat, messageId, text, kb);
    return;
  }
  if (data.startsWith("menu:")) {
    const action = data.slice(5);
    if (["main", "status", "help", "stop", "start"].includes(action)) {
      const [text, kb] = await screen(env, action, now);
      await reply(env, chat, messageId, text, kb);
    }
  }
}
