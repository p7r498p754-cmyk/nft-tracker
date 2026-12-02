// D1 helpers. Settings are either GLOBAL (table kv) or PER USER (a JSON row in `users`, bulky lists in `uside`).
// Code calls kvGet/kvSet the same way for both; the key decides. An env without a uid acts as the owner (OWNER_CHAT_ID).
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

// Keys that belong to one user. Everything else (floors, rates, recent listings, cycle status, ...) is global.
const USER_KEY = /^(watch_filters|watch_draft|await|muted|quiet|tz|digest|digest_day|price_alerts|night|pause_until|active|sent_log|fragment_init|cap_notice|link_template)$/;
const SIDE_KEY = /^watch_list:/;
export const isUserKey = (k) => USER_KEY.test(k);
export const uidOf = (env) => Number(env.uid ?? env.OWNER_CHAT_ID);
const path = (k) => `$."${k.replace(/"/g, "")}"`;

// A view of the env for one user. With `data` (the users.data JSON) reads need no database queries.
export function forUser(env, uid, data = null) {
  const e = Object.create(env);
  e.uid = Number(uid);
  e._cache = null;
  if (data !== null) {
    try { e._cache = typeof data === "string" ? JSON.parse(data) : data; } catch { e._cache = {}; }
    if (!e._cache || typeof e._cache !== "object") e._cache = {};
  }
  return e;
}

export async function kvGet(env, key, dflt = null) {
  if (SIDE_KEY.test(key)) {
    const row = await env.DB.prepare("SELECT v FROM uside WHERE uid=? AND k=?").bind(uidOf(env), key).first();
    return row ? row.v : dflt;
  }
  if (USER_KEY.test(key)) {
    if (env._cache) { const v = env._cache[key]; return v === undefined || v === null ? dflt : String(v); }
    const row = await env.DB.prepare("SELECT json_extract(data, ?) AS v FROM users WHERE uid=?").bind(path(key), uidOf(env)).first();
    return row && row.v !== null && row.v !== undefined ? String(row.v) : dflt;
  }
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(key).first();
  return row ? row.v : dflt;
}

export async function kvSet(env, key, value) {
  if (SIDE_KEY.test(key)) {
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?, 'active', ?, '{}')").bind(uidOf(env), Date.now()),
      env.DB.prepare("INSERT INTO uside(uid,k,v) VALUES(?,?,?) ON CONFLICT(uid,k) DO UPDATE SET v=excluded.v").bind(uidOf(env), key, String(value)),
    ]);
    return;
  }
  if (USER_KEY.test(key)) {
    const uid = uidOf(env);
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?, 'active', ?, '{}')").bind(uid, Date.now()),
      env.DB.prepare("UPDATE users SET data = json_set(data, ?, ?) WHERE uid=?").bind(path(key), String(value), uid),
    ]);
    if (env._cache) env._cache[key] = String(value);
    return;
  }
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

// ---- delivery bookkeeping (per user) ------------------------------------------------------------
export async function wasSent(env, sid) {
  return (await env.DB.prepare("SELECT 1 AS x FROM sent_u WHERE uid=? AND sid=?").bind(uidOf(env), sid).first()) !== null;
}

// Which of these sids were already sent to this user: one indexed query per 50 instead of one per lot.
export async function sentSet(env, sids) {
  const out = new Set();
  const list = [...new Set(sids)];
  for (let i = 0; i < list.length; i += 50) {
    const part = list.slice(i, i + 50);
    const rows = (await env.DB.prepare(`SELECT sid FROM sent_u WHERE uid=? AND sid IN (${part.map(() => "?").join(",")})`)
      .bind(uidOf(env), ...part).all()).results;
    for (const r of rows) out.add(r.sid);
  }
  return out;
}

export async function markSent(env, sid, now) {
  await env.DB.prepare("INSERT OR IGNORE INTO sent_u(uid,sid,at) VALUES(?,?,?)").bind(uidOf(env), sid, Math.floor(now / 1000)).run();
}

// ---- users ------------------------------------------------------------------------------------------
export const getUser = (env, uid) => env.DB.prepare("SELECT uid, status, created_at, data FROM users WHERE uid=?").bind(Number(uid)).first();

export async function countUsers(env, status = "active") {
  return (await env.DB.prepare("SELECT count(*) AS n FROM users WHERE status=?").bind(status).first()).n;
}

export async function setStatus(env, uid, status) {
  await env.DB.prepare("UPDATE users SET status=? WHERE uid=?").bind(status, Number(uid)).run();
}

// Everyone the scan has to look at, with their settings, in ONE query.
export const activeUsers = async (env) =>
  (await env.DB.prepare("SELECT uid, data FROM users WHERE status='active'").all()).results;

// Removes everything stored about a user (the /delete command).
export async function deleteUser(env, uid) {
  const id = Number(uid);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM users WHERE uid=?").bind(id),
    env.DB.prepare("DELETE FROM uside WHERE uid=?").bind(id),
    env.DB.prepare("DELETE FROM sent_u WHERE uid=?").bind(id),
    env.DB.prepare("DELETE FROM outbox WHERE uid=?").bind(id),
  ]);
}

// One-time move of the single-user data (global kv + `sent`) into the owner's user row.
export async function migrateLegacy(env) {
  if (await kvGet(env, "migrated_v2", "") === "1") return;
  const owner = Number(env.OWNER_CHAT_ID);
  if (owner) {
    const legacy = (await env.DB.prepare(
      "SELECT k, v FROM kv WHERE k IN ('watch_filters','watch_draft','muted','quiet','tz','digest','digest_day','price_alerts','night','pause_until','active','sent_log','fragment_init')").all()).results;
    const data = Object.fromEntries(legacy.map((r) => [r.k, r.v]));
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?, 'active', ?, '{}')").bind(owner, Date.now()),
      env.DB.prepare("UPDATE users SET data = json_patch(?, data) WHERE uid=?").bind(JSON.stringify(data), owner),   // existing per-user values win
      env.DB.prepare("INSERT OR IGNORE INTO sent_u(uid,sid,at) SELECT ?, sid, at FROM sent").bind(owner),
    ]);
  }
  await kvSet(env, "migrated_v2", "1");
}
