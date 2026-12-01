// Small helpers over Cloudflare D1.
import { SCHEMA } from "./schema.js";

const ready = new WeakMap();
// Idempotent; runs once per Worker instance.
export function ensureSchema(env) {
  if (!ready.has(env.DB)) {
    const p = env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))).catch((e) => { ready.delete(env.DB); throw e; });
    ready.set(env.DB, p);
  }
  return ready.get(env.DB);
}
export async function kvGet(env, key, dflt = null) {
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(key).first();
  return row ? row.v : dflt;
}

export async function kvSet(env, key, value) {
  await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v")
    .bind(key, String(value)).run();
}

export async function kvJson(env, key, dflt) {
  try {
    const value = JSON.parse(await kvGet(env, key, "null"));
    return value ?? dflt;
  } catch {
    return dflt;
  }
}

export const kvSetJson = (env, key, value) => kvSet(env, key, JSON.stringify(value));

export async function wasSent(env, sid) {
  return (await env.DB.prepare("SELECT 1 AS x FROM sent WHERE sid=?").bind(sid).first()) !== null;
}

// Which of these sids were already sent: one indexed query per 50 instead of one per lot.
export async function sentSet(env, sids) {
  const out = new Set();
  const list = [...new Set(sids)];
  for (let i = 0; i < list.length; i += 50) {
    const part = list.slice(i, i + 50);
    const rows = (await env.DB.prepare(`SELECT sid FROM sent WHERE sid IN (${part.map(() => "?").join(",")})`).bind(...part).all()).results;
    for (const r of rows) out.add(r.sid);
  }
  return out;
}

export async function markSent(env, sid, now) {
  await env.DB.prepare("INSERT OR IGNORE INTO sent(sid,at) VALUES(?,?)").bind(sid, Math.floor(now / 1000)).run();
}
