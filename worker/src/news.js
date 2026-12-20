import { ensureSchema, kvGet, kvSet } from "./db.js";
import { esc, send, tg } from "./telegram.js";
import { release } from "./release.js";

const CHANNEL = "news_channel";

export async function newsSettings(env, owner, target) {
  if (!target) {
    const channel = await kvGet(env, CHANNEL);
    return send(env, owner, [
      channel ? "Канал подключён · " + esc(channel) : "Публикации выключены.",
      "Подключить канал — <code>/admin news @channel</code> или числовой ID канала.",
      "Отключить — <code>/admin news off</code>.",
    ].join("\n"));
  }
  if (target === "off") {
    await kvSet(env, CHANNEL, "");
    return send(env, owner, "Публикации выключены.");
  }
  if (!/^(@[a-zA-Z0-9_]{4,32}|-100\d{6,13})$/.test(target)) {
    return send(env, owner, "Укажите @имя или ID канала после /admin news.");
  }
  let channel;
  try {
    channel = await tg(env, "getChat", { chat_id: target });
    if (channel.type !== "channel" || !Number.isSafeInteger(channel.id)) throw new Error();
    const bot = await tg(env, "getMe");
    const member = await tg(env, "getChatMember", { chat_id: channel.id, user_id: bot.id });
    if (member.status !== "administrator" || !member.can_post_messages) throw new Error();
  } catch {
    return send(env, owner, "Не удалось подключить канал. Проверьте адрес и право бота публиковать сообщения.");
  }
  // Start with the next release, even if an old deployment is replayed.
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES (?, 'previous')").bind("news_post:" + release.id),
    env.DB.prepare("INSERT INTO kv(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v")
      .bind(CHANNEL, String(channel.id)),
  ]);
  return send(env, owner, "Новые обновления будут выходить в канале «" + esc(channel.title) + "». Для отключения — /admin news off.");
}

export async function publishNews(env, id) {
  if (!id || id !== release.id) return new Response("Release mismatch", { status: 409 });
  await ensureSchema(env);
  const channel = await kvGet(env, CHANNEL);
  if (!channel) return new Response("Channel disabled");
  const key = "news_post:" + id;
  // Claim before sending. Telegram cannot deduplicate a retry after a lost response.
  const claim = await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) SELECT ?, 'pending' FROM kv WHERE k=? AND v=?")
    .bind(key, CHANNEL, channel).run();
  if (!claim.meta.changes) {
    if (await kvGet(env, key) === "pending") return new Response("Check delivery", { status: 409 });
    return new Response("Skipped");
  }
  try {
    const post = await send(env, Number(channel), "<b>💎 NFT Tracker · Обновление</b>\n\n" + esc(release.text),
      [[{ text: "Открыть бота", url: "https://t.me/nfttrecker_bot" }]]);
    await kvSet(env, key, post.message_id);
    return new Response("Published");
  } catch (error) {
    if (error.code >= 400 && error.code < 500) {
      await env.DB.prepare("DELETE FROM kv WHERE k=? AND v='pending'").bind(key).run();
    }
    return new Response("Check channel and delivery", { status: 502 });
  }
}
