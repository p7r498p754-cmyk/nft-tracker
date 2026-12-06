// Sales history, stored in one table per UTC day (sd_<day number>) and read through the view `sales`.
//
// Why: the free D1 plan allows 100 000 written rows a day, and a row of an ordinary table costs one write for the row plus one for
// every index, again when it is deleted. Portals reports ~20 000 sales a day, so one sale cost 8 writes (insert 4 + delete 4) and the
// budget was gone with three users. Here a sale is ONE row of a WITHOUT ROWID table keyed (name, model, at, sale_key), and expiry
// drops a whole day-table at once instead of deleting row by row: ≈1 write per sale instead of 8.
//
//   sd_base   permanent, always part of the view (the view's INSTEAD OF INSERT trigger, used by tests and tools, writes here)
//   sd_<n>    sales whose time falls on day number n
//   sales_old the table of the earlier layout, read until all of its rows are older than the retention, then dropped
export const DAY = 86400e3;
const COLS = "sale_key,gift_id,name,model,backdrop,symbol,price,at";
export const dayNo = (at) => Math.floor(Number(at) / DAY);
const partName = (n) => `sd_${n}`;
const DDL = (t) => `CREATE TABLE IF NOT EXISTS ${t} (sale_key TEXT NOT NULL, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL,
  backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL, serial TEXT, PRIMARY KEY (name, model, at, sale_key)) WITHOUT ROWID`;
// D1 accepts only a handful of terms in one compound SELECT (a 6-way UNION ALL fails), so long lists are nested in groups of MAX_TERMS.
const MAX_TERMS = 4;
export function unionAll(items, cols) {
  while (items.length > MAX_TERMS) {
    const next = [];
    for (let i = 0; i < items.length; i += MAX_TERMS) {
      const group = items.slice(i, i + MAX_TERMS);
      next.push(group.length === 1 ? group[0] : `SELECT ${cols} FROM (${group.join(" UNION ALL ")})`);
    }
    items = next;
  }
  return items.join(" UNION ALL ");
}
const select = (t) => `SELECT ${COLS} FROM ${t}`;

async function tables(env) {
  const rows = (await env.DB.prepare("SELECT type, name, sql FROM sqlite_master WHERE name='outbox' OR name='sales' OR name='sales_old' OR name LIKE 'sd\\_%' ESCAPE '\\'").all()).results;
  return { outboxSql: rows.find((r) => r.name === "outbox" && r.type === "table")?.sql ?? "", salesType: rows.find((r) => r.name === "sales")?.type ?? null, viewSql: rows.find((r) => r.name === "sales" && r.type === "view")?.sql ?? "", parts: rows.filter((r) => r.type === "table" && r.name.startsWith("sd_")).map((r) => r.name),
    old: rows.some((r) => r.name === "sales_old") };
}
const numeric = (name) => { const n = Number(name.slice(3)); return Number.isInteger(n) ? n : null; };

// D1 refuses a compound SELECT with too many terms (a view over ~20 tables failed on the day it got one more), so the view never lists more than
// KEEP_DAYS day-tables: older days are folded into sd_base (rows kept) and their tables dropped.
export const KEEP_DAYS = 15;
const viewCreate = (env, parts, old) => {
  const all = [...(old ? ["sales_old"] : []), ...parts.sort()];
  return [
    env.DB.prepare(`CREATE VIEW sales AS ${unionAll(all.map(select), COLS)}`),
    env.DB.prepare(`CREATE TRIGGER sales_ins INSTEAD OF INSERT ON sales BEGIN INSERT OR IGNORE INTO sd_base(${COLS}) VALUES (NEW.sale_key,NEW.gift_id,NEW.name,NEW.model,NEW.backdrop,NEW.symbol,NEW.price,NEW.at); END`),
  ];
};

// Makes sure the layout exists and the view lists exactly the existing day-tables. Cheap when nothing changed (one read).
// `drop`: day-tables to remove; `dropOld`: also remove sales_old.
export async function layout(env, now = Date.now(), { drop = [], dropOld = false, add = [] } = {}) {
  const t = await tables(env);
  if (t.salesType === "table") {                       // the earlier layout: keep its rows readable, new sales go to day-tables
    await env.DB.batch([env.DB.prepare("ALTER TABLE sales RENAME TO sales_old")]);
    t.salesType = null; t.old = true;
  }
  const want = new Set(t.parts.filter((p) => !drop.includes(p)));
  want.add("sd_base"); want.add(partName(dayNo(now)));
  for (const a of add) want.add(a);
  const floor = dayNo(now) - (KEEP_DAYS - 1);
  const stale = [...want].filter((p) => { const n = numeric(p); return n !== null && n < floor && t.parts.includes(p); });
  for (const p of stale) want.delete(p);
  const keepOld = t.old && !dropOld;
  const creates = [], drops = [];
  for (const p of want) if (!t.parts.includes(p)) creates.push(env.DB.prepare(DDL(p)));
  const inView = new Set([...t.viewSql.matchAll(/FROM (sales_old|sd_\w+)/g)].map((m) => m[1]));
  const same = t.salesType === "view" && inView.size === want.size + (keepOld ? 1 : 0) && [...want].every((p) => inView.has(p)) && inView.has("sales_old") === keepOld;
  const merges = stale.map((p) => env.DB.prepare(`INSERT OR IGNORE INTO sd_base(${COLS}) SELECT ${COLS} FROM ${p}`));
  for (const p of [...drop, ...stale]) if (t.parts.includes(p) && p !== "sd_base") drops.push(env.DB.prepare(`DROP TABLE IF EXISTS ${p}`));
  if (dropOld && t.old) drops.push(env.DB.prepare("DROP TABLE IF EXISTS sales_old"));
  // new tables first; the old view goes before anything it lists is folded or dropped; the new view (listing only what exists) comes last.
  const rebuild = !same || stale.length > 0 || drops.length > 0;
  const stmts = [...creates, ...(rebuild ? [env.DB.prepare("DROP VIEW IF EXISTS sales")] : []), ...merges, ...drops, ...(rebuild ? viewCreate(env, [...want], keepOld) : [])];
  if (stmts.length) {
    try { await env.DB.batch(stmts); }
    catch (e) { e.message += ` [batch ${stmts.length}: create ${creates.length} merge ${merges.length} drop ${drops.length} view ${rebuild ? viewCreate(env, [...want], keepOld).length : 0} parts ${want.size} stale ${stale.length}]`; throw e; }
  }
  return { parts: [...want], old: keepOld, outboxSql: t.outboxSql };
}

const serialReady = new WeakMap();
const known = new WeakMap();      // env.DB → Set of day-tables this Worker instance has seen

// Inserts sold items (each {id, at, price, name, model, backdrop, symbol}) into the day-table of their own day. One write per new sale.
export async function addSales(env, sold, now = Date.now()) {
  if (!sold.length) return;
  const seen = known.get(env.DB) ?? new Set(); known.set(env.DB, seen);
  const byDay = new Map();
  for (const s of sold) {
    if (dayNo(s.at) < dayNo(now) - (KEEP_DAYS - 1)) continue;          // older than the window every query reads: not stored
    const d = Math.min(dayNo(s.at), dayNo(now) + 1);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(s);
  }
  const fresh = [...byDay.keys()].map(partName).filter((p) => !seen.has(p));
  if (fresh.length) { await layout(env, now, { add: fresh }); for (const p of fresh) seen.add(p); }
  for (const [d, items] of byDay) {
    const t = partName(d);
    if (!serialReady.has(env.DB)) serialReady.set(env.DB,new Set());
    const ready = serialReady.get(env.DB);
    if (!ready.has(t)) {
      const hasColumn = async () => (await env.DB.prepare("PRAGMA table_info("+t+")").all()).results.some(c=>c.name==="serial");
      if (!await hasColumn()) {
        try { await env.DB.prepare("ALTER TABLE "+t+" ADD COLUMN serial TEXT").run(); }
        catch (error) { if (!await hasColumn()) throw error; }
      }
      ready.add(t);
    }
    const stmts = items.map((s) => env.DB.prepare(`INSERT OR IGNORE INTO ${t}(${COLS},serial) VALUES (?,?,?,?,?,?,?,?,?)`)
      .bind(`${s.id}|${s.at}|${s.price}`, s.id, s.name, s.model, s.backdrop, s.symbol, s.price, s.at, String(s.serial || "") || null));
    for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  }
}

// Removes what is older than the retention without deleting rows one by one.
export async function expire(env, now, cutoff) {
  const t = await tables(env);
  const oldest = dayNo(cutoff);
  const drop = t.parts.filter((p) => { const n = numeric(p); return n !== null && n < oldest; });
  let dropOld = false;
  if (t.old) { const hi = (await env.DB.prepare("SELECT max(at) AS hi FROM sales_old").first())?.hi; dropOld = !(hi > cutoff); }
  await env.DB.prepare("DELETE FROM sd_base WHERE at<?").bind(cutoff).run().catch(() => {});
  if (drop.length || dropOld) await layout(env, now, { drop, dropOld });
  known.delete(env.DB);
  return { dropped: drop.length, dropOld };
}

// FROM-clause over only the day-tables that can hold rows newer than `since`: a scan by time without an index reads these, not 15 days.
export async function since(env, ts) {
  const t = await tables(env);
  const first = dayNo(ts);
  const use = t.parts.filter((p) => { const n = numeric(p); return n === null || n >= first; });
  const all = [...(t.old ? ["sales_old"] : []), ...use];
  return `(${unionAll(all.map(select), COLS)})`;
}

// Plain SQL of the minimal layout (base table + view + insert trigger): for tools and tests that build a database without the Worker.
export const BASE_SQL = [DDL("sd_base"), `CREATE VIEW IF NOT EXISTS sales AS ${select("sd_base")}`,
  `CREATE TRIGGER IF NOT EXISTS sales_ins INSTEAD OF INSERT ON sales BEGIN INSERT OR IGNORE INTO sd_base(${COLS}) VALUES (NEW.sale_key,NEW.gift_id,NEW.name,NEW.model,NEW.backdrop,NEW.symbol,NEW.price,NEW.at); END`];
