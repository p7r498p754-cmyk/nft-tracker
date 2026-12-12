// Mount only on the dedicated Telegram Test webhook in stars-staging.
import app from "./index.js";

export async function fullTestWebhook(request, env) {
  if (new URL(request.url).pathname !== "/test/telegram" || request.method !== "POST")
    return new Response(null, {status:404});
  const secret = env.TEST_DC_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret)
    return new Response(null, {status:403});
  if (!env.FULL_TEST_DB || !env.TEST_TELEGRAM_BOT_TOKEN)
    return new Response(null, {status:503});

  // Keep the invite list in the deployment configuration, separate from bot users.
  const allowed = new Set(String(env.FULL_TEST_INVITES ?? "").split(",").map(id => id.trim()));
  let update;
  try { update = await request.clone().json(); }
  catch { return new Response(null, {status:400}); }
  if (!Number.isSafeInteger(update?.update_id)) return new Response(null, {status:400});
  const kinds = Object.keys(update).filter(key => key !== "update_id");
  if (kinds.length !== 1) return new Response(null, {status:400});
  const [kind] = kinds;
  if (!["message", "callback_query", "pre_checkout_query"].includes(kind))
    return new Response("ok");
  const event = update[kind];
  const uid = event?.from?.id;
  if (!Number.isSafeInteger(uid) || uid <= 0 || !allowed.has(String(uid)))
    return new Response("ok");
  const chat = kind === "message" ? event.chat : event.message?.chat;
  if (kind !== "pre_checkout_query" && (chat?.type !== "private" || chat.id !== uid))
    return new Response("ok");
  return app.fetch(request, {
    DB: env.FULL_TEST_DB,
    WEBHOOK_SECRET: secret,
    TELEGRAM_API_ENV: "test",
    TELEGRAM_BOT_TOKEN: env.TEST_TELEGRAM_BOT_TOKEN,
  });
}
