// Background messages (alerts, summaries) are queued and sent in small batches: one Worker invocation may make only
// ~50 outgoing requests, and Telegram limits how fast one chat can be written to.
import { setStatus, uidOf } from "./db.js";
import { send, sendPreview, TgError } from "./telegram.js";

const CLAIM_MS = 60e3;     // a batch claimed by a crashed or slow invocation is released after a minute
const MAX_ATTEMPTS = 3;

// msg: { text, keyboard?, preview? (t.me/nft link shown above the text) }
export async function enqueue(env, chat, msg, now = Date.now()) {
  await env.DB.prepare("INSERT INTO outbox(uid, payload, at) VALUES (?,?,?)")
    .bind(Number(chat ?? uidOf(env)), JSON.stringify(msg), now).run();
}

export async function backlog(env) {
  return (await env.DB.prepare("SELECT count(*) AS n FROM outbox").first()).n;
}

// Sends up to `limit` queued messages. Safe to run from several cron triggers at once (rows are claimed first).
export async function drain(env, limit = 25, now = Date.now()) {
  const rows = (await env.DB.prepare(
    "UPDATE outbox SET claimed=? WHERE id IN (SELECT id FROM outbox WHERE claimed < ? ORDER BY id LIMIT ?) RETURNING id, uid, payload, attempts")
    .bind(now, now - CLAIM_MS, limit).all()).results;
  rows.sort((a, b) => a.id - b.id);
  let sent = 0;
  const blocked = new Set();
  for (const row of rows) {
    if (blocked.has(row.uid)) { await env.DB.prepare("DELETE FROM outbox WHERE id=?").bind(row.id).run(); continue; }
    let msg;
    try { msg = JSON.parse(row.payload); } catch { await env.DB.prepare("DELETE FROM outbox WHERE id=?").bind(row.id).run(); continue; }
    try {
      await deliverOne(env, row.uid, msg);
      await env.DB.prepare("DELETE FROM outbox WHERE id=?").bind(row.id).run();
      sent++;
    } catch (e) {
      if (!(e instanceof TgError)) throw e;
      if (e.code === 403) {                                  // the user blocked the bot: stop writing to them
        blocked.add(row.uid);
        await setStatus(env, row.uid, "blocked");
        await env.DB.prepare("DELETE FROM outbox WHERE uid=?").bind(row.uid).run();
      } else if (e.code === 429) {                           // too fast: give the rows back, but not before Telegram's retry_after is over
        // A row is claimable once `claimed < now - CLAIM_MS`, so claimed = now + wait - CLAIM_MS postpones it by exactly `wait`.
        const wait = Math.min(Math.max(Number(e.retryAfter) || 1, 1), 3600) * 1000;
        const ids = rows.filter((r) => r.id >= row.id).map((r) => r.id);
        await env.DB.prepare("UPDATE outbox SET claimed=? WHERE id IN (" + ids.map(() => "?").join(",") + ")")
          .bind(now + wait - CLAIM_MS, ...ids).run();
        return sent;
      } else if (row.attempts + 1 >= MAX_ATTEMPTS || e.code === 400) {
        await env.DB.prepare("DELETE FROM outbox WHERE id=?").bind(row.id).run();        // cannot be delivered
      } else {
        await env.DB.prepare("UPDATE outbox SET claimed=0, attempts=attempts+1 WHERE id=?").bind(row.id).run();
      }
    }
  }
  return sent;
}

async function deliverOne(env, uid, msg) {
  if (msg.preview) {
    try {
      await sendPreview(env, uid, msg.text, msg.keyboard, msg.preview);
      return;
    } catch (e) {
      if (!(e instanceof TgError) || e.code !== 400) throw e;      // Telegram refused the gift link: send the text alone
    }
  }
  await send(env, uid, msg.text, msg.keyboard);
}
