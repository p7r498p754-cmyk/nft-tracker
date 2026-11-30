// Prints the Worker secrets as JSON for `wrangler secret bulk`. Values come from the environment only.
import { createHash } from "node:crypto";

const need = ["TELEGRAM_BOT_TOKEN", "PORTALS_API_KEY", "OWNER_CHAT_ID"];
for (const k of need) {
  if (!process.env[k]) {
    console.error(`Не задан секрет ${k} в GitHub → Settings → Secrets and variables → Actions`);
    process.exit(1);
  }
}
const token = process.env.TELEGRAM_BOT_TOKEN;
console.log(JSON.stringify({
  TELEGRAM_BOT_TOKEN: token,
  PORTALS_API_KEY: process.env.PORTALS_API_KEY,
  OWNER_CHAT_ID: process.env.OWNER_CHAT_ID,
  // Derived, so no extra secret is needed; only the Worker and Telegram ever see it.
  WEBHOOK_SECRET: createHash("sha256").update("webhook:" + token).digest("hex").slice(0, 48),
}));
