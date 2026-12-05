import { resetEmojiCache } from "../src/emoji.js";
import { resetCooldowns } from "../src/marketdata.js";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA } from "../src/schema.js";
import { BASE_SQL } from "../src/salesparts.js";

// Minimal D1 look-alike on node:sqlite: prepare().bind().first()/all()/run() and batch().
class Stmt {
  constructor(db, sql, args = [], log = null) { this.db = db; this.sql = sql; this.args = args; this.log = log; }
  bind(...args) { return new Stmt(this.db, this.sql, args, this.log); }
  tick() { if (this.db.__meter && !this.db.__meter.batching) this.db.__meter.calls++; }
  // `ms` = CPU spent inside the SQLite stand-in; real D1 runs elsewhere and costs the Worker no CPU, so load tests subtract it.
  timed(f) { const m = this.db.__meter; const t = m ? process.cpuUsage() : null; try { return f(); } finally { if (m) { const d = process.cpuUsage(t); m.ms += (d.user + d.system) / 1000; } } }
  async first() { this.tick(); this.log?.push(this.sql); return this.timed(() => this.db.prepare(this.sql).get(...this.args) ?? null); }
  async all() { this.tick(); this.log?.push(this.sql); return this.timed(() => ({ results: this.db.prepare(this.sql).all(...this.args) })); }
  async run() { this.tick(); this.log?.push(this.sql); return this.timed(() => { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes } }; }); }
}

export function makeDB({ empty = false } = {}) {
  const db = new DatabaseSync(":memory:");
  if (!empty) { for (const s of SCHEMA) db.exec(s); for (const s of BASE_SQL) db.exec(s); }
  const log = [];
  const meter = { calls: 0, batching: false, ms: 0 };       // D1 API calls: a batch() counts once, however many statements it carries
  db.__meter = meter;
  return {
    log, raw: db, meter,
    prepare: (sql) => new Stmt(db, sql, [], log),
    batch: async (stmts) => { meter.calls++; meter.batching = true; try { const out = []; for (const s of stmts) { const sql = s.sql.trim().toUpperCase(); out.push(/^(SELECT|WITH)/.test(sql) ? await s.all() : await s.run()); } return out; } finally { meter.batching = false; } },
  };
}

export const OWNER = 777;
export const NOW = Date.parse("2026-11-30T12:00:00Z");
export const makeEnv = (extra = {}) => {
  resetEmojiCache();
  resetCooldowns();                       // an exchange paused by an earlier test must not hide this test's mock
  const env = {
    DB: makeDB({ empty: extra.emptyDB }), CATALOG: { collections: [], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} },
    TELEGRAM_BOT_TOKEN: "123:TEST", PORTALS_API_KEY: "key", OWNER_CHAT_ID: String(OWNER),
    WEBHOOK_SECRET: "s3cret", PORTALS_GAP: "0", ...extra,
  };
  // The daily summary is on by default in the bot; tests switch it on where they need it.
  if (!extra.emptyDB) {
    env.DB.raw.prepare("INSERT OR REPLACE INTO kv VALUES ('migrated_v2', '1')").run();
    env.DB.raw.prepare("INSERT INTO users(uid,status,created_at,data) VALUES (?, 'active', 0, ?)")
      .run(OWNER, JSON.stringify({ digest: '{"on":false}' }));
  }
  return env;
};

// A Portals action as the API returns it.
export function action({ id = "g1", name = "Plush Pepe", model = "Pepe with Heart", backdrop = "Dusty Rose",
  symbol = "Coconut", price = "125", minutesAgo = 5, type = "listing", number = 42,
  photo = "https://cdn.portals.tg/p.png", rarity = {} } = {}) {
  const at = (t, v) => ({ type: t, value: v, ...(rarity[t] ? { rarity_per_mille: rarity[t] } : {}) });
  return {
    type, amount: String(price), created_at: new Date(NOW - minutesAgo * 60e3).toISOString(),
    nft: { id, name, external_collection_number: number, photo_url: photo,
           attributes: [at("model", model), at("backdrop", backdrop), at("symbol", symbol)] },
  };
}

// Routes fetch() by URL. Records Telegram calls in `tgCalls`.
export function mockNetwork({ listings = [], purchases = [], listed = null, tgFail = {}, portalsStatus = 200,
  fragmentList = "", fragmentPages = {}, fragmentStatus = 200, emoji = false, extraSearch = null, tgs = {}, floors = null } = {}) {
  const net = { tgCalls: [], portalsCalls: [], fragmentCalls: [], tgsCalls: [] };
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://api.telegram.org/")) {
      const method = url.split("/").pop();
      const payload = init.body instanceof FormData
        ? { chat_id: Number(init.body.get("chat_id")), sticker: "<upload>", bytes: (await init.body.get("sticker").arrayBuffer()).byteLength }
        : JSON.parse(init.body ?? "{}");
      net.tgCalls.push({ method, payload });
      if (tgFail[method]) return json({ ok: false, description: tgFail[method].description }, tgFail[method].code);
      if (method === "getStickerSet") {
        if (!emoji) return json({ ok: false, description: "Bad Request: STICKERSET_INVALID" }, 400);
        const st = (u, i) => ({ custom_emoji_id: String(i), file_unique_id: u });
        return json({ ok: true, result: { sticker_type: "custom_emoji", stickers: payload.name.startsWith("gifts_")
          ? [st("zzz", 1), st("a", "5436006606078769970"), st("b", "5438642075321003231")] : [st("AgADayEAAkkpiVM", 9001), st("AgADpiEAAiAgiFM", 9002)] } });
      }
      if (method === "sendSticker") return json({ ok: true, result: { message_id: 9, sticker: { file_id: "FILE_" + (net.tgCalls.length) } } });
      return json({ ok: true, result: true });
    }
    if (url.startsWith("https://portal-market.com/partners")) {
      net.portalsCalls.push(url);
      if (portalsStatus !== 200) return new Response("denied", { status: portalsStatus });
      const u = new URL(url);
      if (u.pathname.endsWith("/market/actions/")) {
        const types = u.searchParams.getAll("action_types");
        const pool = types.includes("buy") ? purchases : listings;
        const offset = Number(u.searchParams.get("offset"));
        return json({ actions: pool.slice(offset, offset + 20) });
      }
      if (u.pathname.endsWith("/collections/floors")) return floors ? json({ floorPrices: floors }) : json({ message: "Not Found" }, 404);
      if (u.pathname.endsWith("/nfts/search")) {
        const ids = u.searchParams.getAll("ids");
        const results = listings.filter((a) => ids.includes(a.nft.id)).map((a) => ({
          id: a.nft.id, status: (listed ?? (() => true))(a) ? "listed" : "sold", price: a.amount,
          photo_url: a.nft.photo_url, external_collection_number: a.nft.external_collection_number }));
        if (!ids.length || (extraSearch && ids.some((i) => extraSearch[i]))) {
          for (const i of ids) if (extraSearch?.[i]) results.push({ id: i, status: "withdrawn", ...extraSearch[i] });
        }
        return json({ results, total_count: results.length });
      }
    }
    if (url.startsWith("https://nft.fragment.com/gift/") && url.endsWith(".tgs")) {
      const slug = url.slice("https://nft.fragment.com/gift/".length, -4);
      net.tgsCalls.push(slug);
      return tgs[slug] ? new Response(tgs[slug], { status: 200 }) : new Response("nf", { status: 404 });
    }
    if (url.startsWith("https://fragment.com/")) {
      net.fragmentCalls.push(url);
      if (fragmentStatus !== 200) return new Response("x", { status: fragmentStatus });
      if (url.includes("/gifts?")) return new Response(fragmentList, { status: 200 });
      const slug = url.split("/gift/")[1];
      return new Response(fragmentPages[slug] ?? "<html></html>", { status: 200 });
    }
    if (url.includes("starprice.net")) return json({ gifts: [{ name: "Astral Shard" }, { name: "Toy Bear" }] });
    return new Response("not found", { status: 404 });
  };
  net.sent = () => net.tgCalls.filter((c) => c.method === "sendMessage" || c.method === "sendPhoto");
  return net;
}

export const fastPortals = async (env) => {
  const { Portals } = await import("../src/portals.js");
  return new Portals(env, { gap: 0 });
};

export const message = (text, chat = OWNER, id = 1) =>
  ({ update_id: id, message: { from: { id: chat }, text, chat: { id: chat, type: "private" } } });
export const callback = (data, chat = OWNER, id = 1) =>
  ({ update_id: id, callback_query: { id: "cb" + id, data, from: { id: chat },
     message: { message_id: 5, chat: { id: chat, type: "private" } } } });

// Markup copied from the real Fragment pages.
export const fragItem = (slug, num, name, price, { avail = true } = {}) => `<a href="/gift/${slug}-${num}?collection=all&sort=listed&filter=sale" class="tm-grid-item">
 <div class="tm-grid-item-thumb"><img src="https://nft.fragment.com/gift/${slug}-${num}.medium.jpg" class="tm-grid-thumb"/>
 <div class="tm-grid-item-num thin-only"> #${num} </div></div>
 <div class="tm-grid-item-content"><div class="tm-grid-item-name wide-only"><span class="item-name">${name}</span> <span class="item-num">&nbsp;#${num}</span></div>
 <div class="tm-grid-item-values"><div class="tm-grid-item-value tm-value icon-before icon-ton">${price}</div>
 <div class="tm-grid-item-status ${avail ? "tm-status-avail" : "tm-status-sold"}">${avail ? "For sale" : "Sold"}</div></div></div></a>`;
export const fragPage = (model, backdrop, symbol) => ["Model", "Backdrop", "Symbol"].map((label, i) =>
  `<tr><td><div class="table-cell">${label}</div></td><td><div class="table-cell"><div class="table-cell-value tm-value">
   <a href="/gifts/x?attr%5B${label}%5D=%5B%22v%22%5D" class="table-cell-value-link">${[model, backdrop, symbol][i]}</a>
   <span class="tm-rarity"> 3% </span></div></div></td></tr>`).join("");

// A tiny gzip-looking .tgs payload (Telegram animated stickers are gzipped Lottie).
export const TGS = new Uint8Array([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3, 1, 2, 3]);
