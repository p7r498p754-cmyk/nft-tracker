import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, NOW } from "./helpers.js";
import { ensureSchema } from "../src/db.js";
import { addSales, expire, since, layout, dayNo, DAY } from "../src/salesparts.js";

const sale = (id, at, price = 10, name = "Toy Bear", model = "M") => ({ id, at, price, name, model, backdrop: "B", symbol: "S" });
const count = async (env, from = "sales") => (await env.DB.prepare(`SELECT count(*) AS n FROM ${from}`).first()).n;
const tableNames = (env) => env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sd\\_%' ESCAPE '\\'").all().map((r) => r.name);

test("sales go to one table per day, are read through the view, and a repeated sale is ignored", async () => {
  const env = makeEnv({});
  await ensureSchema(env);
  await addSales(env, [sale("a", NOW - 1000), sale("b", NOW - DAY - 1000, 20), sale("c", NOW - 3 * DAY, 30)], NOW);
  await addSales(env, [sale("a", NOW - 1000)], NOW);                                         // the same sale seen again on the next scan
  assert.equal(await count(env), 3);
  assert.ok(tableNames(env).includes(`sd_${dayNo(NOW)}`) && tableNames(env).includes(`sd_${dayNo(NOW - DAY)}`));
  const rows = (await env.DB.prepare("SELECT price FROM sales WHERE name=? AND model=? AND at>? ORDER BY at").bind("Toy Bear", "M", NOW - 2 * DAY).all()).results;
  assert.deepEqual(rows.map((r) => r.price), [20, 10]);                                       // looked up by (name, model, time) across days
});

test("the day-table has no extra index: one stored row per sale", async () => {
  const env = makeEnv({});
  await ensureSchema(env);
  await addSales(env, [sale("a", NOW - 1000)], NOW);
  const idx = env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name=?").all(`sd_${dayNo(NOW)}`).filter((r) => !r.name.startsWith("sqlite_autoindex"));
  assert.equal(idx.length, 0);
});

test("a time scan reads only the recent day-tables", async () => {
  const env = makeEnv({});
  await ensureSchema(env);
  await addSales(env, [sale("a", NOW - 1000), sale("old", NOW - 9 * DAY, 99)], NOW);
  const from = await since(env, NOW - DAY);
  assert.ok(from.includes(`sd_${dayNo(NOW)}`) && !from.includes(`sd_${dayNo(NOW - 9 * DAY)}`));
  assert.equal((await env.DB.prepare(`SELECT count(*) AS n FROM ${from} WHERE at>?`).bind(NOW - DAY).first()).n, 1);
});

test("expiry drops whole old day-tables; recent ones stay", async () => {
  const env = makeEnv({});
  await ensureSchema(env);
  await addSales(env, [sale("a", NOW - 1000), sale("old", NOW - 16 * DAY, 99), sale("mid", NOW - 10 * DAY, 50)], NOW);
  assert.ok(!tableNames(env).includes(`sd_${dayNo(NOW - 16 * DAY)}`));      // older than the window: never stored
  const r = await expire(env, NOW, NOW - 15 * DAY);
  assert.equal(r.dropped, 0);
  assert.equal(await count(env), 2);
});

test("the view never lists more than KEEP_DAYS day-tables: older ones are folded into sd_base with their rows", async () => {
  const env = makeEnv({});
  await ensureSchema(env);
  for (let d = 24; d >= 0; d--) env.DB.raw.exec(`CREATE TABLE IF NOT EXISTS sd_${dayNo(NOW - d * DAY)} (sale_key TEXT NOT NULL, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL, backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL, serial TEXT, PRIMARY KEY (name, model, at, sale_key)) WITHOUT ROWID`);
  env.DB.raw.prepare(`INSERT INTO sd_${dayNo(NOW - 20 * DAY)} VALUES ('k','g','Toy Bear','M','B','S',5,?,NULL)`).run(NOW - 20 * DAY);
  await layout(env, NOW);
  const view = env.DB.raw.prepare("SELECT sql FROM sqlite_master WHERE name='sales'").get().sql;
  assert.ok((view.match(/UNION ALL/g) ?? []).length + 1 <= 17);
  assert.equal(await count(env), 1);                                        // the old row survived the fold
  assert.ok(!tableNames(env).includes(`sd_${dayNo(NOW - 20 * DAY)}`));
});

test("upgrade of a live database: the old `sales` table keeps its rows, new sales use day-tables, the old table is dropped when it expires", async () => {
  const env = makeEnv({ emptyDB: true });
  for (const q of ["CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
    "CREATE TABLE sales (sale_key TEXT PRIMARY KEY, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL, backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL)",
    "CREATE INDEX sales_at ON sales(at)", "CREATE INDEX sales_nm ON sales(name, model, at)"]) env.DB.raw.exec(q);
  env.DB.raw.prepare("INSERT INTO sales VALUES ('o1','g1','Toy Bear','M','B','S',5,?)").run(NOW - 2 * DAY);
  await ensureSchema(env);                                                                  // renames it, creates the view
  assert.equal(await count(env), 1);
  await addSales(env, [sale("n1", NOW - 1000, 7)], NOW);
  assert.equal(await count(env), 2);
  assert.equal(await count(env, "sales_old"), 1);                                          // untouched
  await expire(env, NOW, NOW - 3 * DAY);                                                    // old row is newer than the cutoff: the table stays
  assert.equal(await count(env), 2);
  await expire(env, NOW + 10 * DAY, NOW + 10 * DAY - 3 * DAY);                              // now every old row is expired: dropped without row deletes
  assert.equal(env.DB.raw.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='sales_old'").get().n, 0);
  assert.equal(await count(env), 0);                                                       // the view still works (everything has expired)
});

test("the layout is rebuilt only when the set of tables changes", async () => {
  const env = makeEnv({});
  await ensureSchema(env);
  const before = env.DB.meter.calls;
  await layout(env, NOW);
  await layout(env, NOW);
  const first = env.DB.meter.calls - before;
  await layout(env, NOW);
  assert.equal(env.DB.meter.calls - before - first, 1);                                    // unchanged layout: one read, no writes
});

test("a `sales` view D1 refuses (too many terms) is dropped and rebuilt on the next start", async () => {
  const env = makeEnv({});
  const real = env.DB.batch.bind(env.DB); let failed = false;
  env.DB.batch = async (s) => { if (!failed) { failed = true; throw new Error("D1_ERROR: too many terms in compound SELECT: SQLITE_ERROR"); } return real(s); };
  await ensureSchema(env);
  assert.ok(failed);
  assert.equal(await count(env), 0);                              // the view exists again and is readable
});

test("no compound SELECT in the sales view has more than 5 terms (D1 refuses longer chains)", async () => {
  const { unionAll } = await import("../src/salesparts.js");
  const widest = (sql) => { let best = 0; const stack = [0]; for (let i = 0; i < sql.length; i++) { if (sql[i] === "(") stack.push(0); else if (sql[i] === ")") { best = Math.max(best, stack.pop() + 1); } else if (sql.startsWith("UNION ALL", i)) stack[stack.length - 1]++; } return Math.max(best, stack[0] + 1); };
  for (const n of [1, 4, 5, 6, 17, 40]) assert.ok(widest(unionAll(Array.from({ length: n }, (_, i) => `SELECT a FROM t${i}`), "a")) <= 5, `n=${n}`);
  const env = makeEnv({});
  await ensureSchema(env);
  for (let d = 0; d < 9; d++) env.DB.raw.exec(`CREATE TABLE IF NOT EXISTS sd_${dayNo(NOW - d * DAY)} (sale_key TEXT NOT NULL, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL, backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL, serial TEXT, PRIMARY KEY (name, model, at, sale_key)) WITHOUT ROWID`);
  await layout(env, NOW);
  const view = env.DB.raw.prepare("SELECT sql FROM sqlite_master WHERE name='sales'").get().sql;
  assert.ok(widest(view) <= 5);
  assert.equal(await count(env), 0);
});

test("price series carries candles: open/high/low/close of each bucket from recorded sales", async () => {
  const { series } = await import("../src/history.js");
  const env = makeEnv({});
  await ensureSchema(env);
  const t = Math.floor(NOW / DAY) * DAY + 3600e3;
  env.DB.raw.prepare("INSERT INTO daily(day,k,name,sales_n,med) VALUES (?,?,?,?,?)").run(new Date(NOW).toISOString().slice(0, 10), "toybear", "Toy Bear", 3, 6);
  await addSales(env, [sale("a", t, 5), sale("b", t + 1000, 9), sale("c", t + 2000, 6)].map((s) => ({ ...s, name: "Toy Bear" })), NOW);
  const r = await series(env, "toybear", "7d", NOW);
  const p = r.points.at(-1);
  assert.deepEqual([p.o, p.h, p.l, p.c], [5, 9, 5, 6]);
});
