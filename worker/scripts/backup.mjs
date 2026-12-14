// Backup of the live data, and a proof that it can be restored.
//   node scripts/backup.mjs --verify              restore into a scratch in-memory database and compare row counts and fingerprints (prints numbers only)
//   node scripts/backup.mjs --save backup.json    also write the dump to a file (personal data: keep it private, do not commit)
//   node scripts/backup.mjs --sql restore.sql     also write plain SQL; to restore for real: wrangler d1 execute nft-tracker --file restore.sql
import { createHash } from "node:crypto";
import { writeFileSync, mkdtempSync, linkSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { BACKUP_TABLES, restore, fingerprint, toSql } from "../src/backup.js";
import { SCHEMA } from "../src/schema.js";

const token = process.env.TELEGRAM_BOT_TOKEN;
const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] ?? true : null; };
for (const flag of ["--save", "--sql"]) {
  const path = arg(flag);
  if (path !== null && (typeof path !== "string" || !path || path.startsWith("--"))) {
    throw new Error(flag + " requires a new private output filename");
  }
}
const info = await (await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`)).json();
const base = String(info.result?.url ?? "").replace(/\/$/, "");
const headers = { "x-ingest-secret": createHash("sha256").update("ingest:" + token).digest("hex") };
const dump = {}, totals = {};
for (const t of BACKUP_TABLES) {
  dump[t] = []; let after = 0;
  for (;;) {
    const res = await fetch(`${base}/api/backup?t=${t}&after=${after}`, { headers, redirect: "error" });
    if (!res.ok) throw new Error(`${t}: HTTP ${res.status}`);
    const page = await res.json();
    if (page.table !== t || !Array.isArray(page.rows)) throw new Error(t + ": invalid page");
    if (after === 0) {
      if (!Number.isSafeInteger(page.total) || page.total < 0) throw new Error(t + ": missing row count");
      totals[t] = page.total;
    }
    let previous = after;
    for (const row of page.rows) {
      if (!Number.isSafeInteger(row._rowid) || row._rowid <= previous) throw new Error(t + ": invalid row order");
      previous = row._rowid;
    }
    if (page.next !== null && (previous === after || page.next !== previous)) throw new Error(t + ": invalid cursor");
    dump[t].push(...page.rows);
    if (page.next === null) break;
    after = page.next;
  }
  if (dump[t].length !== totals[t]) throw new Error(t + ": row count changed or export incomplete");
}
if (arg("--verify") || arg("--save") || arg("--sql")) {
  const raw = new DatabaseSync(":memory:");                       // the separate scratch database
  for (const s of SCHEMA) raw.exec(s);
  const db = { prepare: (sql) => ({ bind: (...a) => ({ run: async () => raw.prepare(sql).run(...a) }) }), batch: async (st) => { for (const s of st) await s.run(); } };
  await restore(db, dump);
  let ok = true;
  for (const t of BACKUP_TABLES) {
    const back = raw.prepare(`SELECT rowid AS _rowid, * FROM ${t}`).all();
    const same = (await fingerprint(back)) === (await fingerprint(dump[t])) && back.length === dump[t].length;   // the live table keeps growing while it is downloaded, so its count at the start is only shown for information
    ok &&= same;
    console.log(`${same ? "OK " : "!! "} ${t}: источник ${totals[t]}, скачано ${dump[t].length}, восстановлено ${back.length}`);
  }
  console.log(ok ? "ВОССТАНОВЛЕНИЕ ПРОШЛО УСПЕШНО: все таблицы совпали" : "ВОССТАНОВЛЕНИЕ НЕ СОВПАЛО");
  if (!ok) process.exit(1);
}

// Publish only complete private files. An existing backup must survive a retry.
function savePrivate(path, data) {
  const dir = mkdtempSync(join(dirname(path), ".nft-backup-"));
  try {
    const file = join(dir, "snapshot");
    writeFileSync(file, data, { mode: 0o600, flag: "wx" });
    linkSync(file, path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (arg("--save")) savePrivate(arg("--save"), JSON.stringify(dump));
if (arg("--sql")) savePrivate(arg("--sql"), BACKUP_TABLES.map(t => toSql(t, dump[t])).join("\n"));
