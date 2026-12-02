// Tables are created by the Worker itself on first use, so the deploy token needs no D1 permission.
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sent (sid TEXT PRIMARY KEY, at INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS sales (
    sale_key TEXT PRIMARY KEY, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL,
    backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS sales_at ON sales(at)",
  "CREATE INDEX IF NOT EXISTS sales_name ON sales(name, at)",
  "CREATE INDEX IF NOT EXISTS sales_nm ON sales(name, model, at)",
  `CREATE TABLE IF NOT EXISTS catalog (
    kind TEXT NOT NULL, collection TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, collection, value))`,
];
