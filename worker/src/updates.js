// Exactly-once handling of Telegram webhook updates. Telegram redelivers an update whenever we answer anything but 200, so
// a temporary failure (database or Telegram hiccup) is answered with 500 and the same update_id comes back later; an update
// that already succeeded (or is being handled right now) is skipped, so a command never runs twice.
import { TgError } from "./telegram.js";

export const MAX_TRIES = 3;          // after this many failed deliveries the update is dropped, so one bad update cannot loop forever
const BUSY_MS = 60e3;                // an update "being handled" for longer than this was lost with its crashed invocation

// True when the update should be processed now, false when it is a duplicate.
export async function claim(env, id, now = Date.now()) {
  const row = await env.DB.prepare(
    "INSERT INTO updates_seen(id, at, done, tries) VALUES (?, ?, 0, 0) ON CONFLICT(id) DO UPDATE SET at=excluded.at WHERE done=0 AND at < ? RETURNING tries")
    .bind(id, now, now - BUSY_MS).first();
  return row ? { tries: row.tries } : null;
}

export const finish = (env, id) => env.DB.prepare("UPDATE updates_seen SET done=1 WHERE id=?").bind(id).run();

// Give the update back for Telegram's retry. Returns true when the retry budget is spent (answer 200 and stop).
export async function release(env, id, tries, why = "", payload = "") {
  if (tries + 1 >= MAX_TRIES) {
    await env.DB.batch([env.DB.prepare("UPDATE updates_seen SET done=1 WHERE id=?").bind(id),
      env.DB.prepare("INSERT INTO dead_letters(at, kind, uid, reason, payload) VALUES (?,?,?,?,?)").bind(Date.now(), "update", null, String(why).slice(0, 200), String(payload).slice(0, 600))]);
    return true;
  }
  await env.DB.prepare("UPDATE updates_seen SET at=0, tries=tries+1 WHERE id=?").bind(id).run();
  return false;
}

export const prune = (env, now) => env.DB.prepare("DELETE FROM updates_seen WHERE at < ? AND at > 0 AND done=1").bind(now - 3 * 86400e3).run();

// A failure worth another attempt: the database or Telegram was briefly unavailable. Our own bugs and refusals are not retried.
export function isTransient(e) {
  if (e instanceof TgError) return e.code === null || e.code === 429 || e.code >= 500;
  const m = String(e?.message ?? e);
  if (/D1_ERROR/.test(m)) return !/limit/i.test(m);          // the daily read limit will not clear within minutes: explain and move on
  return /network|fetch failed|timed out|timeout|Internal error/i.test(m);
}
