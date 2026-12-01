// Health report without secrets: Telegram webhook state, then a summary of Worker log events (from `wrangler tail`).
import { readFileSync, existsSync } from "node:fs";

const token = process.env.TELEGRAM_BOT_TOKEN;
const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
const w = res.result ?? {};
console.log("== Telegram webhook ==");
console.log("url is workers.dev:", /workers\.dev/.test(w.url ?? ""), "| pending updates:", w.pending_update_count,
  "| last error:", w.last_error_message ?? "нет",
  w.last_error_date ? `(${Math.round(Date.now() / 1000 - w.last_error_date)} с назад)` : "");

const file = process.argv[2];
if (!file || !existsSync(file)) process.exit(0);
console.log("\n== Worker events during the tail window ==");
// `wrangler tail --format json` prints pretty, multi-line JSON objects one after another: split by brace depth.
function objects(text) {
  const out = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") { if (depth++ === 0) start = i; }
    else if (c === "}" && depth > 0 && --depth === 0) out.push(text.slice(start, i + 1));
  }
  return out;
}
const lines = objects(readFileSync(file, "utf8"));
const counts = {};
for (const line of lines) {
  let e;
  try { e = JSON.parse(line); } catch { continue; }
  const kind = e.event?.cron ? `cron ${e.event.cron}` : e.event?.request ? `webhook ${e.event.request.method}` : "other";
  const cpu = e.cpuTime ?? e.event?.cpuTime;
  if (cpu) (counts.__cpu ??= []).push(`${kind}: ${cpu} ms`);
  const key = `${kind} → ${e.outcome}`;
  counts[key] = (counts[key] ?? 0) + 1;
  for (const x of e.exceptions ?? []) console.log(`EXCEPTION [${kind}]: ${x.name}: ${String(x.message).slice(0, 300)}`);
  for (const l of e.logs ?? []) console.log(`LOG [${kind}]: ${l.message.map(String).join(" ").slice(0, 300)}`);
}
for (const [k, v] of Object.entries(counts)) if (k !== "__cpu") console.log(`${v} × ${k}`);
if (counts.__cpu) console.log("CPU:", counts.__cpu.slice(0, 12).join(" | "));
if (!lines.length) console.log("Событий не было (или журнал недоступен этому токену).");
