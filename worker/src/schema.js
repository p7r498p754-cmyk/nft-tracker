// Tables are created by the Worker itself on first use, so the deploy token needs no D1 permission.
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sent (sid TEXT PRIMARY KEY, at INTEGER NOT NULL)",     // legacy single-user table, read once by the migration
  // `sales` is a view over per-day tables, created by layout() in salesparts.js (see there for why).
  `CREATE TABLE IF NOT EXISTS catalog (
    kind TEXT NOT NULL, collection TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, collection, value))`,
  // --- many users ---
  // One row per Telegram user: status active | waiting (over the user cap) | blocked (blocked the bot);
  // `data` is a JSON object with all of that user's settings (filters, quiet hours, alerts, ...).
  `CREATE TABLE IF NOT EXISTS users (
    uid INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, data TEXT NOT NULL DEFAULT '{}')`,
  "CREATE INDEX IF NOT EXISTS users_status ON users(status)",
  // Bulky per-user lists (picker pages) live outside the users row, which the scan reads every minute.
  "CREATE TABLE IF NOT EXISTS uside (uid INTEGER NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (uid, k))",
  "CREATE TABLE IF NOT EXISTS sent_u (uid INTEGER NOT NULL, sid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, sid))",
  // Which lots each person already received. Keyed (sid, uid) so "who got this lot" for the whole scan is one read of the primary key,
  // and one row costs one database write (the old (uid, sid) table with a second index cost three). Rows are filled from sent_u once.
  "CREATE TABLE IF NOT EXISTS sent_v2 (sid TEXT NOT NULL, uid INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (sid, uid)) WITHOUT ROWID",
  // Messages waiting to be sent: a Worker invocation can make only ~50 outgoing requests, so delivery is queued and drained in batches.
  `CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, payload TEXT NOT NULL,
    claimed INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, prio INTEGER NOT NULL DEFAULT 0)`,
  "DROP INDEX IF EXISTS outbox_claim",       // the queue is short; an index on `claimed` doubled the writes of every claim and delete
  // Daily price history per collection, kept forever (one small row per collection per day): the Mini App's long periods.
  `CREATE TABLE IF NOT EXISTS daily (
    day TEXT NOT NULL, k TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', floor_lo REAL, floor_last REAL,
    sales_n INTEGER NOT NULL DEFAULT 0, med REAL, sales_lo REAL, sales_hi REAL, PRIMARY KEY (day, k))`,
  "CREATE INDEX IF NOT EXISTS daily_k ON daily(k, day)",
  // Telegram Stars purchases. charge_id (Telegram's telegram_payment_charge_id) is unique: a repeated delivery of the same payment is ignored.
  "CREATE TABLE IF NOT EXISTS payments (charge_id TEXT PRIMARY KEY, uid INTEGER NOT NULL, stars INTEGER NOT NULL, days INTEGER NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'paid', refunded_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS payments_uid ON payments(uid, at)",
  // Journal of notifications and commands that were finally lost (never silently): kind = notification | update.
  "CREATE TABLE IF NOT EXISTS dead_letters (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, uid INTEGER, reason TEXT NOT NULL, payload TEXT)",
  "CREATE INDEX IF NOT EXISTS dead_letters_at ON dead_letters(at)",
  // Telegram updates already handled (by update_id): a retried or duplicated delivery must not run a command twice.
  // done=0 with a recent `at` = being handled right now; done=0 with at=0 = failed transiently and waiting for Telegram's retry.
  "CREATE TABLE IF NOT EXISTS updates_seen (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0)",
  // "Мои NFT" (PREMIUM): the person's own gifts and daily snapshots of the portfolio value. Ordinary tables so the backup can page by rowid.

  `CREATE TABLE IF NOT EXISTS portfolio (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, gid TEXT NOT NULL, name TEXT NOT NULL, number INTEGER NOT NULL,
    model TEXT, backdrop TEXT, symbol TEXT, r_model REAL, r_backdrop REAL, r_symbol REAL, issued TEXT, buy_price REAL, buy_cur TEXT, buy_at INTEGER,
    added_at INTEGER NOT NULL, alerts TEXT NOT NULL DEFAULT '{}', UNIQUE (uid, gid))`,
  "CREATE TABLE IF NOT EXISTS pf_hist (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, day INTEGER NOT NULL, value REAL NOT NULL, cost REAL NOT NULL, valued INTEGER NOT NULL, total INTEGER NOT NULL, UNIQUE (uid, day))",
];
