import { publishNews } from "./news.js";
import { telegramMarketIngest } from "./telegram_market.js";
import { handleUpdate } from "./bot.js";
import { scan, scanFragment } from "./scan.js";
import { answerCallback, send } from "./telegram.js";
import { setStatus } from "./db.js";
import { miniApp, ingest, auditEndpoint, backupEndpoint } from "./miniapp.js";
import { claim, finish, release, isTransient } from "./updates.js";
import { ensureSchema } from "./db.js";
import { drain } from "./outbox.js";

export const FRAGMENT_CRON = "1-59/2 * * * *";
// Third trigger, even minutes: only sends queued messages (its own request budget), so a burst of cards clears about twice as fast.
export const DRAIN_CRON = "0-58/2 * * * *";
export const drainOnly = async (env, now = Date.now()) => { await ensureSchema(env); return drain(env, 45, now); };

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
    if (request.method === "GET" && new URL(request.url).pathname === "/api/backup") return backupEndpoint(request, env).catch((e) => new Response(String(e?.message ?? e), { status: 500 }));
    if (request.method === "GET") {
      const page = await miniApp(request, env).catch(() => new Response("error", { status: 500 }));
      if (page) return page;
    }
    if (request.method === "POST" && (new URL(request.url).pathname.startsWith("/api/nft/") || new URL(request.url).pathname === "/api/watch")) return (await miniApp(request, env).catch(() => new Response("error", { status: 500 }))) ?? new Response("not found", { status: 404 });   // Mini App writes (own signature check inside)
    if (request.method === "POST" && new URL(request.url).pathname === "/api/telegram-market") return telegramMarketIngest(request, env);
    if (request.method === "POST" && new URL(request.url).pathname === "/api/ingest") return ingest(request, env);
    if (request.method !== "POST") return new Response("NFT Tracker worker is running");
    if (!env.WEBHOOK_SECRET || request.headers.get("x-telegram-bot-api-secret-token") !== env.WEBHOOK_SECRET) {
      return new Response("forbidden", { status: 403 });
    }
    const url = new URL(request.url);
    if (url.pathname === "/api/news") return publishNews(env, url.searchParams.get("id"));
    let update;
    try {
      update = await request.json();
    } catch {
      return new Response("bad request", { status: 400 });
    }
    const id = Number.isInteger(update?.update_id) ? update.update_id : null;
    let mine = null;                                    // our claim on this update_id
    try {
      if (id !== null) {
        await ensureSchema(env);
        mine = await claim(env, id);
        if (!mine) return new Response("ok");           // already handled (or being handled): Telegram's duplicate, skip
      }
      const m = update.my_chat_member;                  // the person blocked or unblocked the bot
      if (m && m.chat?.type === "private") await setStatus(env, m.chat.id, ["kicked", "left"].includes(m.new_chat_member?.status) ? "blocked" : "active");
      else await handleUpdate(Object.assign(Object.create(env), { APP_URL: new URL(request.url).origin }), update);
      if (mine) await finish(env, id).catch(() => {});
    } catch (e) {
      console.log("update failed:", e?.message ?? e);
      // A temporary failure is answered with 500: Telegram redelivers the same update_id, and `claim` makes sure it runs once.
      if (isTransient(e) && id !== null) {
        const spent = mine ? await release(env, id, mine.tries, e?.message ?? e, JSON.stringify(update)).catch(() => false) : false;
        if (!spent) return new Response("retry", { status: 500 });
      }
      await explainOutage(env, update, e);              // permanent failure or retries spent: tell the person, answer 200
      if (mine) await finish(env, id).catch(() => {});
    }
    return new Response("ok");
  },

  // Cron triggers: every minute Portals, every second minute Fragment (separate invocations, separate CPU budgets).
  async scheduled(event, env, ctx) {
    const job = event.cron === FRAGMENT_CRON ? scanFragment(env) : event.cron === DRAIN_CRON ? drainOnly(env) : scan(env);
    ctx.waitUntil(job.catch((e) => console.log("scan failed:", e?.message ?? e)));
  },
};
