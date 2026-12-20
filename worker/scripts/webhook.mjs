// Points the Telegram bot at the Worker and registers command hints + description.
import { createHash } from "node:crypto";
import { release } from "../src/release.js";
import { COMMANDS } from "../src/bot.js";
import { DESCRIPTION_FREE, SHORT_FREE, DESCRIPTION_PREMIUM, SHORT_PREMIUM } from "../src/texts.js";

// The PREMIUM wording is published only when the owner sets the GitHub variable PREMIUM_PUBLIC=1 (after public sales are opened).
const PUBLIC_PREMIUM = process.env.PREMIUM_PUBLIC === "1";

const token = process.env.TELEGRAM_BOT_TOKEN;
const url = process.env.WORKER_URL;
if (!token || !/^https:\/\/[\w.-]+\.workers\.dev\/?$/.test(url ?? "")) {
  console.error("Нужны TELEGRAM_BOT_TOKEN и WORKER_URL (https://….workers.dev)");
  process.exit(1);
}
const call = async (method, payload) => {
  for (let attempt = 1; ; attempt++) {                       // the runner's route to api.telegram.org sometimes times out: retry
    try { return await once(method, payload); }
    catch (e) { if (attempt >= 4 || !/fetch failed|timeout|ETIMEDOUT/i.test(String(e?.message) + String(e?.cause))) throw e; await new Promise((r) => setTimeout(r, 3000 * attempt)); }
  }
};
const once = async (method, payload) => {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const body = await res.json().catch(() => ({}));
  if (!body.ok) throw new Error(`${method}: ${body.description ?? res.status}`);
  return body.result;
};

const secret = createHash("sha256").update("webhook:" + token).digest("hex").slice(0, 48);
await call("setWebhook", {
  url, allowed_updates: ["message", "callback_query", "my_chat_member", "pre_checkout_query"], max_connections: 20,
  secret_token: secret,
});
await call("setMyCommands", { scope: { type: "all_private_chats" }, commands: PUBLIC_PREMIUM ? COMMANDS : COMMANDS.filter((c) => !["terms", "paysupport"].includes(c.command)) });
await call("setMyDescription", { description: PUBLIC_PREMIUM ? DESCRIPTION_PREMIUM : DESCRIPTION_FREE });
await call("setMyShortDescription", { short_description: PUBLIC_PREMIUM ? SHORT_PREMIUM : SHORT_FREE });
await call("setChatMenuButton", { menu_button: { type: "web_app", text: "📈 Аналитика", web_app: { url: url.replace(/\/$/, "") + "/app" } } });
const info = await call("getWebhookInfo", {});
console.log("Webhook установлен. Ожидает обновлений:", info.pending_update_count, "Последняя ошибка:", info.last_error_message ?? "нет");

if (process.env.GITHUB_EVENT_NAME === "push" && process.env.GITHUB_REF === "refs/heads/main") {
  const endpoint = new URL("/api/news", url);
  endpoint.searchParams.set("id", release.id);
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", headers: { "x-telegram-bot-api-secret-token": secret },
  });
  if (!response.ok) throw new Error("Проверьте публикацию в канале, HTTP " + response.status);
  const result = await response.text();
  if (!["Published", "Skipped", "Channel disabled"].includes(result)) throw new Error("Unexpected news response");
  console.log("Release news:", result);
}
