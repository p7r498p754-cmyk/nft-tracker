import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import { drain, backlog } from "../src/outbox.js";
import { forUser, kvSetJson, kvGet, getUser, countUsers, migrateLegacy } from "../src/db.js";
import { HOURLY_CAP } from "../src/watch.js";

const CAT = { collections: ["Plush Pepe", "Pet Snake", "Toy Bear"], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} };
const cards = (net, chat) => net.tgCalls.filter((c) => c.method === "sendMessage" && c.payload.chat_id === chat && /Подарок найден/.test(c.payload.text));
const lastTo = (net, chat) => net.tgCalls.filter((c) => c.method === "sendMessage" && c.payload.chat_id === chat).at(-1)?.payload;

test("two people get only their own lots, and each lot is sent to each person once", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ listings: [action({ id: "a", name: "Plush Pepe", price: "50" }), action({ id: "b", name: "Toy Bear", price: "20" })] });
  await kvSetJson(env, "watch_filters", [{ id: "1", name: "Plush Pepe" }]);                        // the owner
  await handleUpdate(env, message("/watch Toy Bear", 999), NOW);
  await scan(env, NOW, await fastPortals(env));
  await drain(env, 50, NOW);
  assert.equal(cards(net, OWNER).length, 1);
  assert.match(cards(net, OWNER)[0].payload.text, /Plush Pepe/);
  assert.equal(cards(net, 999).length, 1);
  assert.match(cards(net, 999)[0].payload.text, /Toy Bear/);
  await scan(env, NOW + 60e3, await fastPortals(env));
  await drain(env, 50, NOW + 60e3);
  assert.equal(cards(net, OWNER).length + cards(net, 999).length, 2);                              // nothing repeated
});

test("a newcomer is registered, welcomed, and has independent settings", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await handleUpdate(env, message("/start", 555), NOW);
  assert.equal((await getUser(env, 555)).status, "active");
  assert.match(lastTo(net, 555).text, /Добро пожаловать/);
  await handleUpdate(env, message("/quiet 22-7", 555), NOW);
  assert.equal(await kvGet(forUser(env, OWNER), "quiet", null), null);                            // the owner's quiet hours unchanged
  assert.ok(await kvGet(forUser(env, 555), "quiet", null));
});

test("when the bot is full people wait in a queue and get in when the limit grows", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await kvSetJson(env, "user_cap_v2", 2);                                                             // owner + one more
  await handleUpdate(env, message("/start", 11), NOW);
  await handleUpdate(env, message("/start", 12), NOW);
  assert.equal((await getUser(env, 11)).status, "active");
  assert.equal((await getUser(env, 12)).status, "waiting");
  assert.match(lastTo(net, 12).text, /очереди/);
  await handleUpdate(env, callback("m:home", 12), NOW);                                            // buttons do nothing while waiting
  await handleUpdate(env, message("/admin cap 5", 12), NOW);                                       // and strangers cannot admin
  assert.equal((await getUser(env, 12)).status, "waiting");
  await handleUpdate(env, message("/admin cap 5"), NOW);
  assert.equal((await getUser(env, 12)).status, "active");
  await drain(env, 10, NOW);
  assert.match(lastTo(net, 12).text, /освободилось место/);
});

test("/admin shows the numbers to the owner only", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await handleUpdate(env, message("/start", 11), NOW);
  await handleUpdate(env, message("/admin", 11), NOW);
  assert.doesNotMatch(lastTo(net, 11).text, /Админ/);
  await handleUpdate(env, message("/admin"), NOW);
  assert.match(lastTo(net, OWNER).text, /Активных: <b>2<\/b>/);
});

test("/delete removes every trace of the person", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await handleUpdate(env, message("/watch Toy Bear", 999), NOW);
  await handleUpdate(env, message("/delete", 999), NOW);
  assert.ok(lastTo(net, 999).reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "u:del:yes"));
  assert.ok(await getUser(env, 999));
  await handleUpdate(env, callback("u:del:yes", 999), NOW);
  assert.equal(await getUser(env, 999), null);
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM sent_v2 WHERE uid=999").first()).n, 0);
});

test("a person who blocks the bot is switched off, and returns when they write again", async () => {
  const env = makeEnv({ CATALOG: CAT });
  mockNetwork({});
  await handleUpdate(env, message("/watch Toy Bear", 999), NOW);
  mockNetwork({ tgFail: { sendMessage: { code: 403, description: "Forbidden: bot was blocked by the user" } } });
  const { enqueue } = await import("../src/outbox.js");
  await enqueue(env, 999, { text: "hi" }, NOW);
  await enqueue(env, 999, { text: "again" }, NOW);
  await drain(env, 10, NOW);
  assert.equal((await getUser(env, 999)).status, "blocked");
  assert.equal(await backlog(env), 0);
  mockNetwork({});
  await handleUpdate(env, message("/start", 999), NOW);
  assert.equal((await getUser(env, 999)).status, "active");
});

test("anti-flood: a broad filter cannot send more than the hourly cap", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ listings: [action({ id: "z", name: "Toy Bear", price: "20" })] });
  await kvSetJson(forUser(env, OWNER), "sent_log", Array.from({ length: HOURLY_CAP }, () => NOW - 60e3));
  await kvSetJson(env, "watch_filters", [{ id: "1", name: "Toy Bear" }]);
  await scan(env, NOW, await fastPortals(env));
  await drain(env, 50, NOW);
  const texts = net.tgCalls.filter((c) => c.method === "sendMessage").map((c) => c.payload.text);
  assert.equal(texts.filter((t) => /Подарок найден/.test(t)).length, 0);
  assert.equal(texts.filter((t) => /последний час/.test(t)).length, 1);
});

test("the owner's single-user data moves into their own row once", async () => {
  const env = makeEnv({ CATALOG: CAT });
  env.DB.raw.prepare("DELETE FROM kv WHERE k='migrated_v2'").run();
  env.DB.raw.prepare("INSERT OR REPLACE INTO kv VALUES ('watch_filters', ?)").run(JSON.stringify([{ id: "x", name: "Pet Snake" }]));
  env.DB.raw.prepare("INSERT INTO sent(sid, at) VALUES ('watch:portals:g1:5', 1)").run();
  await migrateLegacy(env);
  await migrateLegacy(env);
  assert.deepEqual(JSON.parse(await kvGet(forUser(env, OWNER), "watch_filters")), [{ id: "x", name: "Pet Snake" }]);
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM sent_v2 WHERE uid=?").bind(OWNER).first()).n, 1);
  assert.equal(await countUsers(env), 1);
});

// ---- Mini App ---------------------------------------------------------------------------------------
import { validInitData, miniApp } from "../src/miniapp.js";
import { recordFloors, recordSales, series } from "../src/history.js";
import { createHmac } from "node:crypto";

const initData = (env, extra = {}) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(NOW / 1000)), query_id: "q", ...extra });
  const text = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(env.TELEGRAM_BOT_TOKEN).digest();
  p.set("hash", createHmac("sha256", secret).update(text).digest("hex"));
  return p.toString();
};

test("Mini App: only Telegram-signed requests get data", async () => {
  const env = makeEnv({ CATALOG: CAT });
  assert.equal(await validInitData(env, initData(env), NOW), true);
  assert.equal(await validInitData(env, initData(env) + "x", NOW), false);
  assert.equal(await validInitData(env, "", NOW), false);
  assert.equal(await validInitData(env, initData(env), NOW + 2 * 86400e3), false);
  const bad = await miniApp(new Request("https://w.example/api/collections"), env, NOW);
  assert.equal(bad.status, 401);
  const ok = await miniApp(new Request("https://w.example/api/collections", { headers: { "x-init-data": initData(env) } }), env, NOW);
  assert.deepEqual((await ok.json()).collections.map((c) => c.name), ["Pet Snake", "Plush Pepe", "Toy Bear"]);
  assert.match(await (await miniApp(new Request("https://w.example/app"), env, NOW)).text(), /Аналитика/);
});

test("price history: floors and daily sales are kept per day and served for every period", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await recordFloors(env, { toybear: 30 }, NOW);
  await recordFloors(env, { toybear: 25 }, NOW + 1000);
  await recordFloors(env, { toybear: 28 }, NOW + 2000);
  for (const [i, price] of [10, 30, 20].entries()) {
    env.DB.raw.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)").run("s" + i, "g" + i, "Toy Bear", "M", "B", "S", price, NOW - 3600e3 * (i + 1));
  }
  await recordSales(env, NOW);
  const day = await env.DB.prepare("SELECT * FROM daily WHERE k='toybear'").first();
  assert.equal(day.floor_lo, 25); assert.equal(day.floor_last, 28); assert.equal(day.sales_n, 3); assert.equal(day.med, 20);
  const week = await series(env, "toybear", "7d", NOW);
  assert.equal(week.points.reduce((a, p) => a + p.n, 0), 3);
  const all = await series(env, "toybear", "all", NOW);
  assert.equal(all.points.length, 1);
  assert.equal(all.points[0].med, 20);
  assert.deepEqual((await series(env, "toybear", "bogus", NOW)).points, []);
});

test("/app opens the Mini App from the bot", async () => {
  const env = makeEnv({ CATALOG: CAT });
  env.APP_URL = "https://w.example";
  const net = mockNetwork({});
  await handleUpdate(env, message("/app", 999), NOW);
  assert.equal(lastTo(net, 999).reply_markup.inline_keyboard[0][0].web_app.url, "https://w.example/app");
});

test("Mini App: series works on a fresh database and for every period", async () => {
  const env = makeEnv({ CATALOG: CAT, emptyDB: true });
  for (const p of ["24h", "7d", "14d", "30d", "90d", "1y", "all"]) {
    const res = await miniApp(new Request(`https://w.example/api/series?k=toybear&p=${p}`, { headers: { "x-init-data": initData(env) } }), env, NOW);
    assert.equal(res.status, 200, p + " " + await res.clone().text());
    assert.deepEqual((await res.json()).points, []);
  }
});

test("Mini App: pictures, Stars rate, and old sales are backfilled into the all-time history", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "rates", { gram_rub: 200, star_rub: 1.6, at: NOW });
  await kvSetJson(env, "thumbs", { toybear: "https://cdn.portals.tg/t.png" });
  env.DB.raw.prepare("INSERT INTO sales VALUES ('a','g1','Toy Bear','M','B','S',10,?)").run(NOW - 5 * 86400e3);
  env.DB.raw.prepare("INSERT INTO sales VALUES ('b','g2','Toy Bear','M','B','S',30,?)").run(NOW - 3 * 86400e3);
  await recordSales(env, NOW);
  const h = { headers: { "x-init-data": initData(env) } };
  const c = await (await miniApp(new Request("https://w.example/api/collections", h), env, NOW)).json();
  assert.equal(c.rate, 125);
  assert.equal(c.collections.find((x) => x.k === "toybear").img, "https://cdn.portals.tg/t.png");
  assert.match(c.collections.find((x) => x.k === "petsnake").img, /^https:\/\/fragment\.com\/file\/gifts\/petsnake\/thumb/);
  const s = await (await miniApp(new Request("https://w.example/api/series?k=toybear&p=all", h), env, NOW)).json();
  assert.equal(s.points.length, 2);
  assert.equal(s.rate, 125);
});

// ---- listing counts from the crawler ---------------------------------------------------------------
import { ingest } from "../src/miniapp.js";
import { countFragment } from "../scripts/crawl-listings.mjs";
import { createHash } from "node:crypto";

test("crawler counts: Fragment page parsing, authenticated ingest, shown in the collections list", async () => {
  const item = (n, avail) => `<a href="/gift/toybear-${n}" class="tm-grid-item"><span class="${avail ? "tm-status-avail" : "tm-status-sold"}">x</span></a>`;
  assert.deepEqual(countFragment(item(1, true) + item(2, true) + item(3, false)), [2, false]);
  assert.deepEqual(countFragment(Array.from({ length: 50 }, (_, i) => item(i, true)).join("")), [50, true]);
  const env = makeEnv({ CATALOG: CAT });
  const secret = createHash("sha256").update("ingest:" + env.TELEGRAM_BOT_TOKEN).digest("hex");
  const send = (headers, body) => ingest(new Request("https://w.example/api/ingest", { method: "POST", headers, body: JSON.stringify(body) }), env, NOW);
  assert.equal((await send({}, { portals: {} })).status, 403);
  assert.equal((await send({ "x-ingest-secret": "x".repeat(64) }, {})).status, 403);
  const ok = await send({ "x-ingest-secret": secret }, { portals: { toybear: [37, false], "bad key!": [1, false], petsnake: [-5, false] }, fragment: { toybear: [50, true] } });
  assert.deepEqual(await ok.json(), { ok: true, portals: 1, fragment: 1 });
  const res = await miniApp(new Request("https://w.example/api/collections", { headers: { "x-init-data": initData(env) } }), env, NOW);
  const bear = (await res.json()).collections.find((c) => c.k === "toybear");
  assert.deepEqual(bear.lots, { portals: [37, false], fragment: [50, true] });
});

test("audit: flags stale and impossible data, reports healthy counts", async () => {
  const { audit } = await import("../src/audit.js");
  const env = makeEnv({ CATALOG: CAT });
  let a = await audit(env, NOW);
  assert.ok(a.problems.some((p) => /Portals давно/.test(p)));
  assert.ok(a.problems.some((p) => /Курс/.test(p)));
  await kvSetJson(env, "cycle", { ok_at: NOW - 60e3 });
  await kvSetJson(env, "floors", { at: NOW, map: { toybear: 30, ghost: 5 } });
  await kvSetJson(env, "rates", { gram_rub: 200, star_rub: 1.6, at: NOW });
  await kvSetJson(env, "listed", { at: NOW, portals: { toybear: [0, false] }, fragment: {} });
  env.DB.raw.prepare("INSERT INTO sales VALUES ('a','g','Toy Bear','M','B','S',-1,?)").run(NOW - 60e3);
  a = await audit(env, NOW);
  assert.ok(a.problems.some((p) => /не в каталоге|нет в каталоге/.test(p) && /ghost/.test(p)));
  assert.ok(a.problems.some((p) => /цена ≤ 0|ценой ≤ 0/.test(p)));
  assert.ok(a.problems.some((p) => /0 лотов на Portals: toybear/.test(p)));
  assert.equal(a.rates.stars_per_gram, 125);
});

test("Mini App: attribute lists and sales narrowed by model, backdrop and symbol", async () => {
  const cat = { ...CAT, models: { "Toy Bear": ["Aqua", "Gold"] }, backdropsBy: { "Toy Bear": ["Amber", "Onyx"] }, symbols: { "Toy Bear": ["Star"] } };
  const env = makeEnv({ CATALOG: cat });
  const ins = env.DB.raw.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)");
  ins.run("a", "g1", "Toy Bear", "Aqua", "Amber", "Star", 10, NOW - 3600e3);
  ins.run("b", "g2", "Toy Bear", "Gold", "Amber", "Star", 50, NOW - 2 * 3600e3);
  ins.run("c", "g3", "Toy Bear", "Gold", "Onyx", "Star", 70, NOW - 86400e3);
  const get = async (path) => (await miniApp(new Request("https://w.example" + path, { headers: { "x-init-data": initData(env) } }), env, NOW)).json();
  const a = await get("/api/attrs?k=toybear");
  assert.deepEqual([a.models, a.backdrops, a.symbols].map((l) => l.map((o) => o.n)), [["Aqua", "Gold"], ["Amber", "Onyx"], ["Star"]]);
  const gold = await get("/api/series?k=toybear&p=7d&m=Gold");
  assert.equal(gold.total, 2); assert.equal(gold.filtered, true);
  assert.deepEqual(gold.recent.map((r) => r.price), [50, 70]);
  const both = await get("/api/series?k=toybear&p=all&m=Gold&b=Onyx");
  assert.equal(both.total, 1); assert.equal(both.days, 14);                                 // long periods are capped to the raw-sales window
  assert.equal((await get("/api/attrs?k=nothing")).error, "not found");
});

test("crawler samples are merged per collection and served with the attribute lists", async () => {
  const cat = { ...CAT, models: { "Toy Bear": ["Aqua", "Gold"] }, backdropsBy: {}, allBackdrops: ["Amber"], symbols: { "Toy Bear": ["Star"] } };
  const env = makeEnv({ CATALOG: cat });
  const secret = createHash("sha256").update("ingest:" + env.TELEGRAM_BOT_TOKEN).digest("hex");
  const send = (body) => ingest(new Request("https://w.example/api/ingest", { method: "POST", headers: { "x-ingest-secret": secret }, body: JSON.stringify(body) }), env, NOW);
  await send({ samples: { toybear: { model: { Aqua: 11 }, backdrop: { Amber: 5 }, symbol: { Star: -3, Bad: "x" } } } });
  await send({ samples: { toybear: { model: { Gold: 22 } }, "bad key": { model: { X: 1 } } } });
  const res = await miniApp(new Request("https://w.example/api/attrs?k=toybear", { headers: { "x-init-data": initData(env) } }), env, NOW);
  const a = await res.json();
  assert.deepEqual(a.models, [{ n: "Aqua", num: 11 }, { n: "Gold", num: 22 }]);   // merged, not replaced
  assert.deepEqual(a.backdrops, [{ n: "Amber", num: 5 }]);
  assert.deepEqual(a.symbols, [{ n: "Star", num: null }]);                          // invalid number ignored
});

test("Mini App page: the script that reaches the phone is valid JavaScript", async () => {
  const { PAGE } = await import("../src/miniapp_page.js");
  const js = PAGE.match(/<script>\n([\s\S]*)<\/script><\/body>/)[1];
  assert.doesNotThrow(() => new Function(js), "syntax error in the page script");
});

test("combos: whole gifts are stored per collection and served for previewing a full selection", async () => {
  const env = makeEnv({ CATALOG: { ...CAT, models: { "Toy Bear": ["Aqua"] }, backdropsBy: {}, allBackdrops: [], symbols: {} } });
  const secret = createHash("sha256").update("ingest:" + env.TELEGRAM_BOT_TOKEN).digest("hex");
  const body = { combos: { toybear: [[11, "Aqua", "Amber", "Star"], [12, "Gold", "Onyx", "Moon"], [0, "x", "y", "z"], "junk"], "bad key": [[1, "a", "b", "c"]] } };
  await ingest(new Request("https://w.example/api/ingest", { method: "POST", headers: { "x-ingest-secret": secret }, body: JSON.stringify(body) }), env, NOW);
  const res = await miniApp(new Request("https://w.example/api/attrs?k=toybear", { headers: { "x-init-data": initData(env) } }), env, NOW);
  assert.deepEqual((await res.json()).combos, [[11, "Aqua", "Amber", "Star"], [12, "Gold", "Onyx", "Moon"]]);
});

test("rates: coins with logos + Bank of Russia fiat, every 5 minutes, failures keep the last values", async () => {
  const { refreshCrypto } = await import("../src/scan.js");
  const env = makeEnv({ CATALOG: CAT });
  let calls = 0, cbrDown = false, cgDown = false;
  globalThis.fetch = async (url) => {
    calls++;
    if (/coinpaprika|binance|okx|kucoin/.test(String(url))) return new Response("x", { status: 500 });
    if (String(url).includes("coingecko")) return cgDown ? new Response("x", { status: 429 }) : new Response(JSON.stringify([
      { symbol: "btc", name: "Bitcoin", current_price: 90000, price_change_percentage_24h: -1.234, image: "https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png" },
      { symbol: "evil", name: "Evil", current_price: 1, price_change_percentage_24h: null, image: "https://evil.example/x.png" },
      { symbol: "zero", name: "Zero", current_price: 0 }]), { status: 200 });
    return cbrDown ? new Response("x", { status: 500 }) : new Response(JSON.stringify({ Valute: { USD: { Value: 80, Previous: 78, Nominal: 1 }, KZT: { Value: 16, Previous: 16, Nominal: 100 } } }), { status: 200 });
  };
  await refreshCrypto(env, NOW);
  await refreshCrypto(env, NOW + 60e3);                      // too soon
  assert.equal(calls, 5);                                    // three exchanges (all down) + CoinGecko + the Bank of Russia; the second refresh was too soon
  cgDown = true; cbrDown = true;
  await refreshCrypto(env, NOW + 10 * 60e3);                 // both fail: old values stay
  const get = async () => (await miniApp(new Request("https://w.example/api/crypto", { headers: { "x-init-data": initData(env) } }), env, NOW)).json();
  const d = await get();
  assert.deepEqual(d.rows.map((r) => r.sym), ["BTC", "EVIL"]);
  assert.equal(d.rows[0].rub, 7200000);                      // dollars × the Bank of Russia dollar rate
  assert.equal(d.rows[0].img, "https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png");
  assert.equal(d.rows[1].img, null);                         // pictures only from CoinGecko's own hosts
  assert.equal(d.usd_rub, 80);
  assert.deepEqual(d.fiat.map((f) => [f.code, f.rub, f.chg]), [["USD", 80, 2.56]]);   // only the dollar, no other countries' currencies
});

test("rates: when CoinGecko is empty or down the Coinpaprika fallback fills the coins and the reason is recorded", async () => {
  const { refreshCrypto } = await import("../src/scan.js");
  const { kvJson } = await import("../src/db.js");
  const env = makeEnv({ CATALOG: CAT });
  globalThis.fetch = async (url) => {
    if (String(url).includes("coingecko")) return new Response("[]", { status: 200 });
    if (String(url).includes("coinpaprika")) return new Response(JSON.stringify([{ id: "btc-bitcoin", symbol: "btc", name: "Bitcoin", rank: 1, quotes: { USD: { price: 91000, percent_change_24h: 0.5 } } }, { id: "bad id!", symbol: "x", name: "X", rank: 2, quotes: { USD: { price: 1 } } }]), { status: 200 });
    return new Response("x", { status: 500 });
  };
  await refreshCrypto(env, NOW);
  const c = await kvJson(env, "crypto", null);
  assert.deepEqual(c.rows.map((r) => [r.sym, r.img]), [["BTC", "https://static.coinpaprika.com/coin/btc-bitcoin/logo.png"], ["X", null]]);
  assert.equal(c.err_coins, null);                              // coins did load
  assert.match(c.coins_skipped, /пустой ответ/);                // the refusing sources are still noted
  assert.match(c.err_fiat, /HTTP 500/);
});

test("coin chart: Binance candles in rubles, cached, falls back to the next exchange and to stale data, bad input rejected", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "crypto", { at: NOW, usd_rub: 80, rows: [] });
  let calls = 0, firstDown = false, allDown = false;
  const urls = [];
  globalThis.fetch = async (url) => {
    calls++; urls.push(String(url));
    if (allDown || (firstDown && String(url).includes("binance"))) return new Response("x", { status: 403 });
    if (String(url).includes("okx")) return new Response(JSON.stringify({ code: "0", data: [["2000", "1", "2", "0.5", "12.5"], ["1000", "1", "2", "0.5", "10"]] }), { status: 200 });   // newest first, like the real API
    return new Response(JSON.stringify([[1000, "1", "2", "0.5", "10", "1"], [2000, "1", "2", "0.5", "12.5", "1"]]), { status: 200 });
  };
  const get = async (qs, t = NOW) => miniApp(new Request("https://w.example/api/coinchart?" + qs, { headers: { "x-init-data": initData(env) } }), env, t);
  let r = await get("s=BTC&p=1d");
  const d = await r.json();
  assert.equal(d.cur, "RUB");
  assert.deepEqual(d.pts, [[1000, 800], [2000, 1000]]);          // closing price × the dollar rate
  assert.ok(urls[0].includes("symbol=BTCUSDT") && urls[0].includes("interval=15m"));
  await get("s=BTC&p=1d", NOW + 30e3);
  assert.equal(calls, 1);                                         // second view comes from the cache
  firstDown = true;
  assert.equal((await get("s=ETH&p=7d")).status, 200);            // Binance refused: OKX answers
  allDown = true;
  assert.equal((await get("s=BTC&p=1d", NOW + 600e3)).status, 200);   // expired cache but all hosts down: stale chart beats none
  assert.equal((await get("s=DOGE&p=1d")).status, 404);
  assert.equal((await get("s=BT%24&p=1d")).status, 400);
  assert.equal((await get("s=BTC&p=5y")).status, 400);
});

test("rates: Binance is the main coin source: prices, 24h change and logos, with the listed order kept", async () => {
  const { refreshCrypto } = await import("../src/scan.js");
  const { kvJson } = await import("../src/db.js");
  const env = makeEnv({ CATALOG: CAT });
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (String(url).includes("binance")) return new Response(JSON.stringify([
      { symbol: "TRXUSDT", lastPrice: "0.30", priceChangePercent: "-0.27" }, { symbol: "BTCUSDT", lastPrice: "59000.5", priceChangePercent: "-4.47" }, { symbol: "ETHUSDT", lastPrice: "0" }]), { status: 200 });
    return new Response(JSON.stringify({ Valute: { USD: { Value: 80, Previous: 80, Nominal: 1 } } }), { status: 200 });
  };
  await refreshCrypto(env, NOW);
  const c = await kvJson(env, "crypto", null);
  assert.deepEqual(c.rows.map((r) => [r.sym, r.name, r.usd, r.chg]), [["BTC", "Bitcoin", 59000.5, -4.47], ["TRX", "TRON", 0.3, -0.27]]);   // listed order, zero price dropped
  assert.equal(c.rows[0].img, "https://assets.coincap.io/assets/icons/btc@2x.png");
  assert.equal(c.err_coins, null);
  assert.ok(!urls.some((u) => /coingecko|coinpaprika/.test(u)));      // the refused sources are not even asked
});

test("coin chart: the dollar from Bank of Russia history, GRAM from Toncoin candles, Stars scaled from Toncoin", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "crypto", { at: NOW, usd_rub: 80, rows: [] });
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (String(url).includes("cbr.ru")) return new Response('<?xml version="1.0" encoding="windows-1251"?><ValCurs ID="R01235"><Record Date="01.12.2026" Id="R01235"><Nominal>1</Nominal><Value>79,5000</Value></Record><Record Date="02.12.2026" Id="R01235"><Nominal>1</Nominal><Value>80,2500</Value></Record></ValCurs>', { status: 200 });
    if (String(url).includes("symbol=GRAMUSDT")) return new Response("{}", { status: 400 });       // the pair under the new ticker does not exist here: the old ticker is tried next
    if (String(url).includes("binance")) return new Response(JSON.stringify([[1000, "1", "2", "0.5", "2", "1"], [2000, "1", "2", "0.5", "3", "1"]]), { status: 200 });
    return new Response("x", { status: 500 });
  };
  const get = async (qs) => miniApp(new Request("https://w.example/api/coinchart?" + qs, { headers: { "x-init-data": initData(env) } }), env, NOW);
  const usd = await (await get("s=USD&p=1m")).json();
  assert.deepEqual(usd.pts.map((p) => p[1]), [79.5, 80.25]);          // rubles already, not multiplied again
  assert.ok(urls.some((u) => u.includes("VAL_NM_RQ=R01235")));
  const gram = await (await get("s=GRAM&p=7d")).json();
  assert.deepEqual(gram.pts.map((p) => p[1]), [160, 240]);            // Toncoin candles × the dollar rate
  assert.ok(urls.some((u) => u.includes("symbol=TONUSDT")));
  assert.equal((await get("s=STARS&p=7d")).status, 404);              // no Stars rate saved yet
  await kvSetJson(env, "rates", { gram_rub: 160, star_rub: 1.6, at: NOW });
  const stars = await (await get("s=STARS&p=7d")).json();
  assert.deepEqual(stars.pts.map((p) => Math.round(p[1] * 100) / 100), [1.6, 2.4]);   // Toncoin's shape × (Stars rate / GRAM rate)
  assert.equal(stars.est, true);
});

test("outbox: after Telegram's 429 the rows wait for retry_after before the next attempt", async () => {
  const { enqueue } = await import("../src/outbox.js");
  const env = makeEnv({ CATALOG: CAT });
  await enqueue(env, OWNER, { text: "one" }, NOW);
  await enqueue(env, OWNER, { text: "two" }, NOW);
  let limited = true, calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return limited ? new Response(JSON.stringify({ ok: false, description: "Too Many Requests", parameters: { retry_after: 30 } }), { status: 429 })
      : new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  };
  assert.equal(await drain(env, 25, NOW), 0);
  assert.equal(calls, 1);                                          // stopped at the first refusal
  assert.equal(await drain(env, 25, NOW + 10e3), 0);               // next cycle, still inside the 30 s: nothing is sent
  assert.equal(calls, 1);
  limited = false;
  assert.equal(await drain(env, 25, NOW + 31e3), 2);               // after the wait both go out, in order
  assert.equal(await backlog(env), 0);
});

test("upgrade of a live database: old tables keep working, already-sent lots are not sent again, saved indexes are dropped", async () => {
  const env = makeEnv({ emptyDB: true, CATALOG: CAT });
  for (const q of ["CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)", "CREATE TABLE sent (sid TEXT PRIMARY KEY, at INTEGER NOT NULL)",
    "CREATE TABLE sales (sale_key TEXT PRIMARY KEY, gift_id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL, backdrop TEXT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL, at INTEGER NOT NULL)",
    "CREATE INDEX sales_name ON sales(name, at)",
    "CREATE TABLE users (uid INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, data TEXT NOT NULL DEFAULT '{}')",
    "CREATE TABLE sent_u (uid INTEGER NOT NULL, sid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, sid))",
    "CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, payload TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)",
    "CREATE INDEX outbox_claim ON outbox(claimed, id)", "INSERT INTO kv VALUES ('migrated_v2','1')"]) env.DB.raw.exec(q);
  await env.DB.prepare("INSERT INTO users(uid,status,created_at,data) VALUES (?, 'active', 0, ?)").bind(OWNER, JSON.stringify({ watch_filters: JSON.stringify([{ id: "a", name: "Plush Pepe" }]), digest: '{"on":false}' })).run();
  env.DB.raw.prepare("INSERT INTO sent_u VALUES (?,?,?)").run(OWNER, "watch:portals:old1:125", Math.floor(NOW / 1000));    // sent before the upgrade
  const net = mockNetwork({ listings: [action({ id: "old1", minutesAgo: 1 }), action({ id: "new1", minutesAgo: 1 })] });
  await scan(env, NOW, await fastPortals(env));
  await drain(env, 25, NOW);
  const texts = net.sent().map((m) => m.payload.text);
  assert.equal(texts.length, 1, "only the new lot is sent; the one recorded in the old table is not repeated");
  assert.equal(env.DB.raw.prepare("SELECT count(*) AS n FROM sent_v2").get().n, 2);
  const idx = env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map((r) => r.name);
  assert.ok(!idx.includes("sales_name") && !idx.includes("outbox_claim"));
});

test("dead letters: a notification Telegram refuses and an update that keeps failing are written to the journal, not lost silently", async () => {
  const { enqueue } = await import("../src/outbox.js");
  const { audit } = await import("../src/audit.js");
  const env = makeEnv({ CATALOG: CAT });
  await enqueue(env, OWNER, { text: "card that cannot be delivered" }, NOW);
  await enqueue(env, OWNER, { text: "card that is fine" }, NOW);
  globalThis.fetch = async (url, init) => /card that cannot/.test(init?.body ?? "")
    ? new Response(JSON.stringify({ ok: false, description: "Bad Request: message is too long" }), { status: 400 })
    : new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  assert.equal(await drain(env, 25, NOW), 1);
  assert.equal(await backlog(env), 0);
  const rows = env.DB.raw.prepare("SELECT kind, uid, reason, payload FROM dead_letters").all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "notification");
  assert.equal(rows[0].uid, OWNER);
  assert.match(rows[0].reason, /400/);
  assert.match(rows[0].payload, /cannot be delivered/);
  const a = await audit(env, NOW + 1000);
  assert.equal(a.lost_24h.notification, 1);
});

test("backup: dump in pages, restore into a separate database, fingerprints match; the SQL form restores too; the endpoint needs the secret", async () => {
  const { dumpPage, restore, fingerprint, toSql, BACKUP_TABLES } = await import("../src/backup.js");
  const { backupEndpoint } = await import("../src/miniapp.js");
  const { DatabaseSync } = await import("node:sqlite");
  const { SCHEMA } = await import("../src/schema.js");
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "floors", { at: NOW, map: { a: 1.5 } });
  await env.DB.prepare("INSERT INTO users(uid,status,created_at,data) VALUES (5,'active',1,?)").bind(JSON.stringify({ note: "it's «ok»" })).run();
  for (let i = 0; i < 1600; i++) env.DB.raw.prepare("INSERT INTO catalog VALUES (?,?,?)").run("model", "Plush Pepe", "M" + i);
  const dump = {};
  for (const t of BACKUP_TABLES) { dump[t] = []; let after = 0; for (;;) { const p = await dumpPage(env, t, after); dump[t].push(...p.rows); if (p.next === null) break; after = p.next; } }
  assert.equal(dump.catalog.length, 1600);                                 // more than one page
  const mk = () => { const raw = new DatabaseSync(":memory:"); for (const s of SCHEMA) raw.exec(s);
    return { raw, db: { prepare: (sql) => ({ bind: (...a) => ({ run: async () => raw.prepare(sql).run(...a) }) }), batch: async (st) => { for (const s of st) await s.run(); } } }; };
  const a = mk();
  await restore(a.db, dump);
  const b = mk();
  b.raw.exec(BACKUP_TABLES.map((t) => toSql(t, dump[t])).join("\n"));
  for (const t of BACKUP_TABLES) {
    const want = await fingerprint(dump[t]);
    assert.equal(await fingerprint(a.raw.prepare(`SELECT rowid AS _rowid, * FROM ${t}`).all()), want, t + " via restore()");
    assert.equal(await fingerprint(b.raw.prepare(`SELECT rowid AS _rowid, * FROM ${t}`).all()), want, t + " via SQL");
  }
  assert.equal(JSON.parse(a.raw.prepare("SELECT data FROM users WHERE uid=5").get().data).note, "it's «ok»");     // quotes and non-ASCII survive
  const get = (h) => backupEndpoint(new Request("https://w.example/api/backup?t=users", { headers: h }), env);
  assert.equal((await get({})).status, 403);
  const secret = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ingest:" + env.TELEGRAM_BOT_TOKEN)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  assert.equal((await get({ "x-ingest-secret": secret })).status, 200);
  assert.equal((await backupEndpoint(new Request("https://w.example/api/backup?t=sent_v2", { headers: { "x-ingest-secret": secret } }), env)).status, 400);
});

test("backup: the first page reports the row count even when 'after' arrives as the text \"0\"", async () => {
  const { dumpPage } = await import("../src/backup.js");
  const env = await makeEnv();
  await env.DB.prepare("INSERT INTO kv(k,v) VALUES ('a','1')").run().catch(() => {});
  const p = await dumpPage(env, "kv", "0");
  assert.equal(typeof p.total, "number");
});

test("My gifts isolates exact serial and collection across days", async () => {
  const {addSales} = await import("../src/salesparts.js");
  const env = makeEnv({CATALOG:CAT});
  const sale = {name:"Toy Bear",serial:"42",model:"Gold",backdrop:"Amber",symbol:"Star",price:10,at:NOW,id:"a"};
  await addSales(env,[sale,sale,{...sale,at:NOW-86400000,price:8},
    {...sale,id:"b",serial:"43"},{...sale,id:"c",name:"Pet Snake"},{...sale,id:"42",serial:""}],NOW);
  const request = new Request("https://w.example/api/gift?k=toybear&n=42",{headers:{"x-init-data":initData(env)}});
  const data = await (await miniApp(request,env,NOW)).json();
  assert.deepEqual(data.sales?.map(s=>s.price),[10,8],JSON.stringify(data));
});
