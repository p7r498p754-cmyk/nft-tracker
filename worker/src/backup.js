// Backup and restore of the Worker's data. The dump is read table by table in small pages (a free-plan invocation has ~10 ms of CPU,
// so a whole database cannot be serialized in one request), and can be turned into plain SQL for `wrangler d1 execute`.
// The raw sales history (day-tables, 15 days) is not backed up: it refills from Portals and the long-term history is in `daily`.
// sent_v2 (the "already sent" marks) and updates_seen are not backed up: losing them can repeat a card seen in the last minutes, nothing more.
export const BACKUP_TABLES = ["kv", "users", "uside", "daily", "catalog", "outbox", "dead_letters", "payments", "portfolio", "pf_hist"];
const PAGE = 1500;

export async function dumpPage(env, table, afterRaw = 0) {
  const after = Number(afterRaw) || 0;                  // the query string gives "0", which is truthy as text
  if (!BACKUP_TABLES.includes(table)) throw new Error("unknown table");
  const rows = (await env.DB.prepare(`SELECT rowid AS _rowid, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ${PAGE}`).bind(after).all()).results;
  const total = after ? null : (await env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first()).n;
  return { table, total, rows, next: rows.length === PAGE ? rows[rows.length - 1]._rowid : null };
}

const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");

// Plain SQL (one INSERT per row) from rows as returned by dumpPage, for restoring into D1 or a scratch database.
export function toSql(table, rows) {
  return rows.map((r) => {
    const cols = Object.keys(r).filter((c) => c !== "_rowid");
    return `INSERT OR REPLACE INTO ${table}(${cols.join(",")}) VALUES (${cols.map((c) => q(r[c])).join(",")});`;
  }).join("\n");
}

// Restores dumped rows into a database that already has the tables (see schema.js). Returns row counts per table.
export async function restore(db, dump) {
  const counts = {};
  for (const [table, rows] of Object.entries(dump)) {
    if (!BACKUP_TABLES.includes(table)) continue;
    for (let i = 0; i < rows.length; i += 50) {
      await db.batch(rows.slice(i, i + 50).map((r) => {
        const cols = Object.keys(r).filter((c) => c !== "_rowid");
        return db.prepare(`INSERT OR REPLACE INTO ${table}(${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).bind(...cols.map((c) => r[c]));
      }));
    }
    counts[table] = rows.length;
  }
  return counts;
}

// Order-independent fingerprint of a table's rows, to prove a restore is identical to the source.
export async function fingerprint(rows) {
  let h = 0n;
  for (const r of rows) {
    const s = JSON.stringify(Object.keys(r).filter((c) => c !== "_rowid").sort().map((c) => [c, r[c]]));
    let x = 1469598103934665603n;
    for (let i = 0; i < s.length; i++) { x ^= BigInt(s.charCodeAt(i)); x = (x * 1099511628211n) & 0xffffffffffffffffn; }
    h = (h + x) & 0xffffffffffffffffn;
  }
  return rows.length + ":" + h.toString(16);
}
