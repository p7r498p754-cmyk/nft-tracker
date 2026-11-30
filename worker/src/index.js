import { handleUpdate } from "./bot.js";
import { scan, scanFragment } from "./scan.js";

export const FRAGMENT_CRON = "1-59/2 * * * *";

export default {
  // Telegram webhook: instant replies to commands and buttons.
  async fetch(request, env) {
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
      await handleUpdate(env, update);
    } catch (e) {
      // Answer 200 anyway: a retry storm from Telegram is worse than one lost reply.
      console.log("update failed:", e?.message ?? e);
    }
    return new Response("ok");
  },

  // Cron triggers: every minute Portals, every second minute Fragment (separate invocations, separate CPU budgets).
  async scheduled(event, env, ctx) {
    const job = event.cron === FRAGMENT_CRON ? scanFragment(env) : scan(env);
    ctx.waitUntil(job.catch((e) => console.log("scan failed:", e?.message ?? e)));
  },
};
