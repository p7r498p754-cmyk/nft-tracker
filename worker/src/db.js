// D1 helpers. Settings are either GLOBAL (table kv) or PER USER (a JSON row in `users`, bulky lists in `uside`).
// Code calls kvGet/kvSet the same way for both; the key decides. An env without a uid acts as the owner (OWNER_CHAT_ID).
import { layout } from "./salesparts.js";
import { SCHEMA } from "./schema.js";

const ready = new WeakMap();
// Idempotent; runs once per Worker instance.
export function ensureSchema(env) {
  if (!ready.has(env.DB)) {
    const stage = (name, f) => f().catch((e) => { try { e.message += ` [${name}]`; } catch { /* read-only */ } throw e; });
    const run = () => stage("schema", () => env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)))).then(() => stage("layout", () => layout(env)));
    // A `sales` view with more terms than D1 allows makes statements fail ("too many terms in compound SELECT"): drop it (the day-tables
    // hold the data) and let layout() build a compliant one.
    const heal = async () => { for (const q of ["DROP TRIGGER IF EXISTS sales_ins", "DROP VIEW IF EXISTS sales"]) await env.DB.prepare(q).run().catch(() => {}); };
    const p = run()
      .catch(async (e) => { if (!/compound SELECT/i.test(String(e?.message))) throw e; await heal(); return run(); })
      .then((l) => (/\bprio\b/.test(l.outboxSql) ? null : env.DB.prepare("ALTER TABLE outbox ADD COLUMN prio INTEGER NOT NULL DEFAULT 0").run().catch(() => {})))   // tables made before PREMIUM lack it; checked with the layout read, no extra call
      .catch((e) => { ready.delete(env.DB); throw e; });
    ready.set(env.DB, p);
  }
  return ready.get(env.DB);
}

// ---- scan-scoped batching ----
// A free-plan invocation may make only ~50 database calls. During a scan, writes are collected (groups stay together, so a card
// and its "already sent" mark are saved atomically) and sent in a few batch() calls; global settings and "already sent" marks
// are read once. `scanEnv` returns a view of the env with these helpers switched on; without it every call runs immediately.
export function scanEnv(env) {
  const e = Object.create(env);
  e._wb = []; e._gc = new Map(); e._sc = new Map(); e._sent = null;
  return e;
}
// Run (or, inside a scan, collect) a group of write statements that must be saved together.
export async function write(env, ...stmts) {
  if (env._wb) { env._wb.push(stmts); return; }
  if (stmts.length === 1) await stmts[0].run(); else await env.DB.batch(stmts);
}
export async function flushWrites(env, chunk = 90) {
  const groups = env._wb ?? [];
  env._wb = [];
  let cur = [];
  const out = [];
  for (const g of groups) { if (cur.length + g.length > chunk && cur.length) { out.push(cur); cur = []; } cur.push(...g); }
  if (cur.length) out.push(cur);
  for (const part of out) await env.DB.batch(part);
  return out.length;
}
// Which (user, lot) pairs were already sent: one indexed read for the whole scan instead of one per user.
export async function preloadSent(env, sids) {
  const map = new Map();
  const list = [...new Set(sids)];
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    for (const r of (await env.DB.prepare(`SELECT uid, sid FROM sent_v2 WHERE sid IN (${part.map(() => "?").join(",")})`).bind(...part).all()).results) {
      if (!map.has(r.sid)) map.set(r.sid, new Set());
      map.get(r.sid).add(r.uid);
    }
  }
  env._sent = map;
  return map;
}

// Keys that belong to one user. Everything else (floors, rates, recent listings, cycle status, ...) is global.
const USER_KEY = /^(plan_until|plan_note|day_cnt|last_card|limit_notice|watch_filters|watch_draft|await|muted|quiet|tz|digest|digest_day|price_alerts|night|pause_until|active|sent_log|telegram_init|fragment_init|cap_notice|link_template)$/;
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
  if (env._gc?.has(key)) { const v = env._gc.get(key); return v === null ? dflt : v; }
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(key).first();
  env._gc?.set(key, row ? row.v : null);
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
    if (env._cache) env._cache[key] = String(value);
    await write(env,
      env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?, 'active', ?, '{}')").bind(uid, Date.now()),
      env.DB.prepare("UPDATE users SET data = json_set(data, ?, ?) WHERE uid=?").bind(path(key), String(value), uid));
    return;
  }
  if (env._gc?.get(key) === String(value)) return;            // already stored with this very value in this scan: a write would change nothing but still cost a row
  env._gc?.set(key, String(value));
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
  return (await env.DB.prepare("SELECT 1 AS x FROM sent_v2 WHERE sid=? AND uid=?").bind(sid, uidOf(env)).first()) !== null;
}

// Which of these sids were already sent to this user: one indexed query per 50 instead of one per lot.
export async function sentSet(env, sids) {
  const out = new Set();
  if (env._sent) { const me = uidOf(env); for (const sid of sids) if (env._sent.get(sid)?.has(me)) out.add(sid); return out; }   // preloaded for the scan
  const list = [...new Set(sids)];
  for (let i = 0; i < list.length; i += 50) {
    const part = list.slice(i, i + 50);
    const rows = (await env.DB.prepare(`SELECT sid FROM sent_v2 WHERE uid=? AND sid IN (${part.map(() => "?").join(",")})`)
      .bind(uidOf(env), ...part).all()).results;
    for (const r of rows) out.add(r.sid);
  }
  return out;
}

export async function markSent(env, sid, now) {
  if (env._sent) { if (!env._sent.has(sid)) env._sent.set(sid, new Set()); env._sent.get(sid).add(uidOf(env)); }
  await write(env, env.DB.prepare("INSERT OR IGNORE INTO sent_v2(sid,uid,at) VALUES(?,?,?)").bind(sid, uidOf(env), Math.floor(now / 1000)));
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
    env.DB.prepare("DELETE FROM sent_v2 WHERE uid=?").bind(id),
    env.DB.prepare("DELETE FROM outbox WHERE uid=?").bind(id),
  ]);
}

// One-time move of the single-user data (global kv + `sent`) into the owner's user row.
export async function migrateLegacy(env) {
  if (await kvGet(env, "sent_v2", "") !== "1") {            // one-time copy into the new "already sent" table (recent rows only, nothing is resent)
    await env.DB.prepare("INSERT OR IGNORE INTO sent_v2(sid,uid,at) SELECT sid, uid, at FROM sent_u").run().catch(() => {});
    await kvSet(env, "sent_v2", "1");
  }
  if (await kvGet(env, "migrated_v2", "") === "1") return;
  const owner = Number(env.OWNER_CHAT_ID);
  if (owner) {
    const legacy = (await env.DB.prepare(
      "SELECT k, v FROM kv WHERE k IN ('watch_filters','watch_draft','muted','quiet','tz','digest','digest_day','price_alerts','night','pause_until','active','sent_log','fragment_init')").all()).results;
    const data = Object.fromEntries(legacy.map((r) => [r.k, r.v]));
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?, 'active', ?, '{}')").bind(owner, Date.now()),
      env.DB.prepare("UPDATE users SET data = json_patch(?, data) WHERE uid=?").bind(JSON.stringify(data), owner),   // existing per-user values win
      env.DB.prepare("INSERT OR IGNORE INTO sent_v2(sid,uid,at) SELECT sid, ?, at FROM sent").bind(owner),
    ]);
  }
  await kvSet(env, "migrated_v2", "1");
}
