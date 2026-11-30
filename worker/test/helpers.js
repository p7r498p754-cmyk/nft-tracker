import { DatabaseSync } from "node:sqlite";
import { SCHEMA } from "../src/schema.js";

// Minimal D1 look-alike on node:sqlite: prepare().bind().first()/all()/run() and batch().
class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Stmt(this.db, this.sql, args); }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes } }; }
}

export function makeDB({ empty = false } = {}) {
  const db = new DatabaseSync(":memory:");
  if (!empty) for (const s of SCHEMA) db.exec(s);
  return {
    prepare: (sql) => new Stmt(db, sql),
    batch: async (stmts) => { for (const s of stmts) await s.run(); return []; },
  };
}

export const OWNER = 777;
export const NOW = Date.parse("2026-11-30T12:00:00Z");
export const makeEnv = (extra = {}) => ({
  DB: makeDB({ empty: extra.emptyDB }), CATALOG: { collections: [], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} }, TELEGRAM_BOT_TOKEN: "123:TEST", PORTALS_API_KEY: "key", OWNER_CHAT_ID: String(OWNER),
  WEBHOOK_SECRET: "s3cret", ...extra,
});

// A Portals action as the API returns it.
export function action({ id = "g1", name = "Plush Pepe", model = "Pepe with Heart", backdrop = "Dusty Rose",
  symbol = "Coconut", price = "125", minutesAgo = 5, type = "listing", number = 42 } = {}) {
  return {
    type, amount: String(price), created_at: new Date(NOW - minutesAgo * 60e3).toISOString(),
    nft: { id, name, external_collection_number: number, photo_url: "https://cdn.portals.tg/p.png",
           attributes: [{ type: "model", value: model }, { type: "backdrop", value: backdrop }, { type: "symbol", value: symbol }] },
  };
}

// Routes fetch() by URL. Records Telegram calls in `tgCalls`.
export function mockNetwork({ listings = [], purchases = [], listed = null, tgFail = {}, portalsStatus = 200 } = {}) {
  const net = { tgCalls: [], portalsCalls: [] };
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://api.telegram.org/")) {
      const method = url.split("/").pop();
      const payload = JSON.parse(init.body ?? "{}");
      net.tgCalls.push({ method, payload });
      if (tgFail[method]) return json({ ok: false, description: tgFail[method].description }, tgFail[method].code);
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
      if (u.pathname.endsWith("/nfts/search")) {
        const ids = u.searchParams.getAll("ids");
        const results = listings.filter((a) => ids.includes(a.nft.id)).map((a) => ({
          id: a.nft.id, status: (listed ?? (() => true))(a) ? "listed" : "sold", price: a.amount }));
        return json({ results, total_count: results.length });
      }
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
