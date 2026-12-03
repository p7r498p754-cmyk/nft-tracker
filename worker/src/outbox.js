// Background messages (alerts, summaries) are queued and sent in small batches: one Worker invocation may make only
// ~50 outgoing requests, and Telegram limits how fast one chat can be written to.
import { setStatus, uidOf, write } from "./db.js";
import { send, sendPreview, TgError } from "./telegram.js";

const CLAIM_MS = 60e3;     // a batch claimed by a crashed or slow invocation is released after a minute
const MAX_ATTEMPTS = 3;

// msg: { text, keyboard?, preview? (t.me/nft link shown above the text) }
export async function enqueue(env, chat, msg, now = Date.now(), prio = 0) {     // prio 1 = PREMIUM: goes out first
  await write(env, env.DB.prepare("INSERT INTO outbox(uid, payload, at, prio) VALUES (?,?,?,?)")
    .bind(Number(chat ?? uidOf(env)), JSON.stringify(msg), now, prio));
}

export async function backlog(env) {
  return (await env.DB.prepare("SELECT count(*) AS n FROM outbox").first()).n;
}

// Sends up to `limit` queued messages. Safe to run from several cron triggers at once (rows are claimed first).
export async function drain(env, limit = 25, now = Date.now()) {
  const rows = (await env.DB.prepare(
    "UPDATE outbox SET claimed=? WHERE id IN (SELECT id FROM outbox WHERE claimed < ? ORDER BY prio DESC, id LIMIT ?) RETURNING id, uid, payload, attempts")
    .bind(now, now - CLAIM_MS, limit).all()).results;
  rows.sort((a, b) => a.id - b.id);
  let sent = 0;
  const blocked = new Set();
  const done = [];                    // delivered or undeliverable: removed in ONE statement at the end (one database call, not one per message)
  const retry = [];                   // failed this time: released for another attempt
  const lost = [];                    // given up on: written to the dead-letter journal
  const settle = async () => {
    const stmts = [];
    if (done.length) stmts.push(env.DB.prepare(`DELETE FROM outbox WHERE id IN (${done.map(() => "?").join(",")})`).bind(...done));
    if (retry.length) stmts.push(env.DB.prepare(`UPDATE outbox SET claimed=0, attempts=attempts+1 WHERE id IN (${retry.map(() => "?").join(",")})`).bind(...retry));
    for (const l of lost) stmts.push(deadLetter(env, "notification", l.uid, l.reason, l.payload, now));
    if (stmts.length) await env.DB.batch(stmts);
  };
  for (const row of rows) {
    if (blocked.has(row.uid)) { done.push(row.id); continue; }
    let msg;
    try { msg = JSON.parse(row.payload); } catch { done.push(row.id); lost.push({ uid: row.uid, reason: "повреждённое сообщение", payload: row.payload }); continue; }
    try {
      await deliverOne(env, row.uid, msg);
      done.push(row.id);
      sent++;
    } catch (e) {
      if (!(e instanceof TgError)) { await settle(); throw e; }
      if (e.code === 403) {                                  // the user blocked the bot: stop writing to them
        blocked.add(row.uid);
        done.push(row.id);
        await setStatus(env, row.uid, "blocked");
        await env.DB.prepare("DELETE FROM outbox WHERE uid=?").bind(row.uid).run();
      } else if (e.code === 429) {                           // too fast: give the rows back, but not before Telegram's retry_after is over
        // A row is claimable once `claimed < now - CLAIM_MS`, so claimed = now + wait - CLAIM_MS postpones it by exactly `wait`.
        const wait = Math.min(Math.max(Number(e.retryAfter) || 1, 1), 3600) * 1000;
        const ids = rows.filter((r) => r.id >= row.id && !done.includes(r.id)).map((r) => r.id);
        await settle();
        await env.DB.prepare("UPDATE outbox SET claimed=? WHERE id IN (" + ids.map(() => "?").join(",") + ")")
          .bind(now + wait - CLAIM_MS, ...ids).run();
        return sent;
      } else if (row.attempts + 1 >= MAX_ATTEMPTS || e.code === 400) {
        done.push(row.id);                                   // cannot be delivered
        lost.push({ uid: row.uid, reason: `${e.code ?? "сеть"}: ${String(e.message).slice(0, 120)}`, payload: row.payload });
      } else {
        retry.push(row.id);
      }
    }
  }
  await settle();
  return sent;
}

// Journal of things that were finally lost (a card or reply that could not be delivered, an update dropped after its retries),
// so a gap never goes unnoticed. Kept 30 days; the audit reports the counts.
export const deadLetter = (env, kind, uid, reason, payload, now = Date.now()) =>
  env.DB.prepare("INSERT INTO dead_letters(at, kind, uid, reason, payload) VALUES (?,?,?,?,?)")
    .bind(now, kind, uid ?? null, String(reason).slice(0, 200), String(payload ?? "").slice(0, 600));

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
