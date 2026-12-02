import { handleUpdate } from "./bot.js";
import { scan, scanFragment } from "./scan.js";
import { answerCallback, send } from "./telegram.js";
import { setStatus } from "./db.js";
import { miniApp, ingest, auditEndpoint } from "./miniapp.js";

export const FRAGMENT_CRON = "1-59/2 * * * *";

// When the free database refuses work (daily limit), still tell the person what is going on.
async function explainOutage(env, update, error) {
  if (!/D1_ERROR/.test(String(error?.message ?? ""))) return;
  const chat = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
  if (!Number.isInteger(chat)) return;
  const limit = /limit/i.test(error.message);
  const text = limit
    ? "⚠️ Бесплатная база Cloudflare исчерпала дневной лимит чтения. Меню и уведомления вернутся после 00:00 UTC (03:00 МСК). Расход базы уже уменьшен, чтобы это не повторялось."
    : "⚠️ База Cloudflare временно не отвечает. Попробуйте через минуту.";
  try {
    if (update.callback_query?.id) await answerCallback(env, String(update.callback_query.id), "⚠️ База временно недоступна");
    await send(env, chat, text);
  } catch { /* nothing more we can do */ }
}

export default {
  // Telegram webhook: instant replies to commands and buttons.
  async fetch(request, env) {
    if (request.method === "GET" && new URL(request.url).pathname === "/api/audit") return auditEndpoint(request, env).catch((e) => new Response(String(e?.message ?? e), { status: 500 }));
    if (request.method === "GET") {
      const page = await miniApp(request, env).catch(() => new Response("error", { status: 500 }));
      if (page) return page;
    }
    if (request.method === "POST" && new URL(request.url).pathname === "/api/ingest") return ingest(request, env);
    if (request.method !== "POST") return new Response("NFT Tracker worker is running");
    if (!env.WEBHOOK_SECRET || request.headers.get("x-telegram-bot-api-secret-token") !== env.WEBHOOK_SECRET) {
      return new Response("forbidden", { status: 403 });
    }
    let update;
    try {
      update = await request.json();
    } catch {
      return new Response("bad request", { status: 400 });
    }
    try {
      const m = update.my_chat_member;               // the person blocked or unblocked the bot
      if (m && m.chat?.type === "private") await setStatus(env, m.chat.id, ["kicked", "left"].includes(m.new_chat_member?.status) ? "blocked" : "active").catch(() => {});
      else await handleUpdate(Object.assign(Object.create(env), { APP_URL: new URL(request.url).origin }), update);
    } catch (e) {
      // Answer 200 anyway: a retry storm from Telegram is worse than one lost reply.
      console.log("update failed:", e?.message ?? e);
      await explainOutage(env, update, e);
    }
    return new Response("ok");
  },

  // Cron triggers: every minute Portals, every second minute Fragment (separate invocations, separate CPU budgets).
  async scheduled(event, env, ctx) {
    const job = event.cron === FRAGMENT_CRON ? scanFragment(env) : scan(env);
    ctx.waitUntil(job.catch((e) => console.log("scan failed:", e?.message ?? e)));
  },
};
