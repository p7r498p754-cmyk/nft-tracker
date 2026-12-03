// Tables are created by the Worker itself on first use, so the deploy token needs no D1 permission.
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sent (sid TEXT PRIMARY KEY, at INTEGER NOT NULL)",     // legacy single-user table, read once by the migration
  `CREATE TABLE IF NOT EXISTS sales (
    sale_key TEXT PRIMARY KEY, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL,
    backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS sales_at ON sales(at)",
  "CREATE INDEX IF NOT EXISTS sales_name ON sales(name, at)",
  "CREATE INDEX IF NOT EXISTS sales_nm ON sales(name, model, at)",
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
  // Messages waiting to be sent: a Worker invocation can make only ~50 outgoing requests, so delivery is queued and drained in batches.
  `CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, payload TEXT NOT NULL,
    claimed INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS outbox_claim ON outbox(claimed, id)",
  // Daily price history per collection, kept forever (one small row per collection per day): the Mini App's long periods.
  `CREATE TABLE IF NOT EXISTS daily (
    day TEXT NOT NULL, k TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', floor_lo REAL, floor_last REAL,
    sales_n INTEGER NOT NULL DEFAULT 0, med REAL, sales_lo REAL, sales_hi REAL, PRIMARY KEY (day, k))`,
  "CREATE INDEX IF NOT EXISTS daily_k ON daily(k, day)",
  // Telegram updates already handled (by update_id): a retried or duplicated delivery must not run a command twice.
  // done=0 with a recent `at` = being handled right now; done=0 with at=0 = failed transiently and waiting for Telegram's retry.
  "CREATE TABLE IF NOT EXISTS updates_seen (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0)",
];
