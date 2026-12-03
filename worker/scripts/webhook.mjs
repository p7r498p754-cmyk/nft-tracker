// Points the Telegram bot at the Worker and registers command hints + description.
import { createHash } from "node:crypto";
import { COMMANDS } from "../src/bot.js";

const token = process.env.TELEGRAM_BOT_TOKEN;
const url = process.env.WORKER_URL;
if (!token || !/^https:\/\/[\w.-]+\.workers\.dev\/?$/.test(url ?? "")) {
  console.error("Нужны TELEGRAM_BOT_TOKEN и WORKER_URL (https://….workers.dev)");
  process.exit(1);
}
const call = async (method, payload) => {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const body = await res.json().catch(() => ({}));
  if (!body.ok) throw new Error(`${method}: ${body.description ?? res.status}`);
  return body.result;
};

await call("setWebhook", {
  url, allowed_updates: ["message", "callback_query", "my_chat_member", "pre_checkout_query"], max_connections: 20,
  secret_token: createHash("sha256").update("webhook:" + token).digest("hex").slice(0, 48),
});
await call("setMyCommands", { scope: { type: "all_private_chats" }, commands: COMMANDS });
await call("setMyDescription", { description: "Бесплатный бот для коллекционеров подарков Telegram. Следит за Portals и Fragment и присылает карточку, когда появляется лот под ваш фильтр: коллекция, модель, фон, узор, цена, скидка к рынку. Ещё есть лучшие предложения, алерты на цену и ежедневная сводка. Вопросы: @nishjta" });
await call("setMyShortDescription", { short_description: "Бесплатные уведомления о подарках Telegram: Portals и Fragment" });
await call("setChatMenuButton", { menu_button: { type: "web_app", text: "📈 Аналитика", web_app: { url: url.replace(/\/$/, "") + "/app" } } });
const info = await call("getWebhookInfo", {});
console.log("Webhook установлен. Ожидает обновлений:", info.pending_update_count, "Последняя ошибка:", info.last_error_message ?? "нет");
