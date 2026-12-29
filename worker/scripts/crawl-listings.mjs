// Counts how many lots are for sale right now per collection (Portals partner API + Fragment public pages)
// and sends the numbers to the Worker. Runs in GitHub Actions: no Worker CPU limits, and slow enough not to starve the bot's Portals quota.
import { createHash } from "node:crypto";

const portalsKey = process.env.PORTALS_API_KEY;
const token = process.env.TELEGRAM_BOT_TOKEN;
const B = "https://portal-market.com/partners";
const UA = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORTALS_GAP = 2500;      // ≈0.4 requests/second: the bot shares the same 1 rps key
const PAGE = 50, PORTALS_MAX = 200;

export const countFragment = (html) => {
  const items = [...html.matchAll(/<a\s[^>]*class="[^"]*tm-grid-item[^"]*"[^>]*>[\s\S]*?<\/a>/g)].filter((m) => m[0].includes("tm-status-avail")).length;
  return [items, /data-next-offset=/.test(html) || items >= PAGE];       // [count, "and maybe more"]
};

async function portals(path) {
  for (let a = 0; a < 6; a++) {
    await sleep(PORTALS_GAP);
    const r = await fetch(B + path, { redirect: "error", headers: { accept: "application/json", authorization: "partners " + portalsKey } });
    if (r.status === 429) { await sleep(10000 * (a + 1)); continue; }
    if (!r.ok) throw new Error(`${path.split("?")[0]}: HTTP ${r.status}`);
    return r.json();
  }
  throw new Error("Portals: лимит запросов");
}

// One real gift number per model / backdrop / symbol: its picture (and animation) shows how that attribute looks.
async function crawlPortals(collections, samples, combos) {
  const out = {};
  for (const c of collections) {
    let n = 0, more = false;
    for (let off = 0; off < PORTALS_MAX; off += PAGE) {
      const d = await portals(`/nfts/search?status=listed&collection_id=${c.id}&limit=${PAGE}&offset=${off}`);
      const got = (d.results ?? []).filter((x) => x.status === "listed").length;
      n += got;
      for (const x of d.results ?? []) {
        const num = String(x.tg_id ?? "").match(/-(\d{1,9})$/)?.[1];
        if (!num) continue;
        const at = Object.fromEntries((x.attributes ?? []).map((a) => [a.type, String(a.value ?? "").slice(0, 80)]));
        const list = (combos[c.short_name] ??= []);
        if (list.length < 120) list.push([Number(num), at.model ?? "", at.backdrop ?? "", at.symbol ?? ""]);   // whole gifts, to preview an exact combination
        for (const a of x.attributes ?? []) {
          if (!["model", "backdrop", "symbol"].includes(a.type) || !a.value) continue;
          ((samples[c.short_name] ??= {})[a.type] ??= {})[String(a.value).slice(0, 80)] ??= Number(num);
        }
      }
      if (got < PAGE) break;
      if (off + PAGE >= PORTALS_MAX) more = true;
    }
    out[c.short_name] = [n, more];
  }
  return out;
}

async function crawlFragment(collections) {
  const out = {};
  for (const c of collections) {
    try {
      const r = await fetch(`https://fragment.com/gifts/${c.short_name}?filter=sale`, { headers: UA });
      if (r.ok) out[c.short_name] = countFragment(await r.text());
    } catch { /* leave this collection out */ }
    await sleep(900);
  }
  return out;
}

if (process.argv[1]?.endsWith("crawl-listings.mjs")) {
  if (!portalsKey || !token) { console.log("::warning::нужны PORTALS_API_KEY и TELEGRAM_BOT_TOKEN"); process.exit(0); }
  const info = await (await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`)).json();
  const base = String(info?.result?.url ?? "").replace(/\/$/, "");
  if (!/^https:\/\/[\w.-]+\.workers\.dev$/.test(base)) { console.log("::warning::адрес Worker не найден"); process.exit(0); }
  let pv;
  try { pv = await portals("/collections/preview"); }
  catch (error) {
    if (!/HTTP 403/.test(error.message)) throw error;
    console.log("::warning::Portals недоступен. Пропускаем обновление счётчиков.");
    process.exit(0);
  }
  const collections = (pv.collections ?? []).filter((c) => c.id && c.short_name);
  console.log("коллекций:", collections.length);
  const samples = {}, combos = {};
  const [p, f] = await Promise.all([crawlPortals(collections, samples, combos).catch((e) => { console.log("::warning::Portals:", e.message); return {}; }), crawlFragment(collections)]);
  console.log("Portals:", Object.keys(p).length, "коллекций; Fragment:", Object.keys(f).length);
  const secret = createHash("sha256").update("ingest:" + token).digest("hex");
  const res = await fetch(base + "/api/ingest", { redirect: "error", method: "POST", headers: { "content-type": "application/json", "x-ingest-secret": secret }, body: JSON.stringify({ portals: p, fragment: f, samples, combos }) });
  console.log("отправлено:", res.status, await res.text());
  if (!res.ok) process.exit(1);
}
