import { handleUpdate } from "./bot.js";
import { scan } from "./scan.js";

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

  // Cron trigger, every minute: scan Portals and send matching lots.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(scan(env).catch((e) => console.log("scan failed:", e?.message ?? e)));
  },
};
