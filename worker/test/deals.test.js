import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import { computeDeals, dealsScreen, remember } from "../src/deals.js";
import * as watch from "../src/watch.js";
import { kvGet, kvJson, kvSetJson } from "../src/db.js";
import { parseEvent } from "../src/portals.js";

const lastText = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload;
const ev = (o) => parseEvent(action(o));
const sold = (n, price, extra = {}) => Array.from({ length: n }, (_, i) =>
  action({ id: "s" + extra.name + i, price, type: "buy", minutesAgo: 60 * (i + 1), ...extra }));

async function seedSales(env, rows) {
  for (const a of rows) {
    const e = parseEvent(a);
    await env.DB.prepare("INSERT OR IGNORE INTO sales VALUES (?,?,?,?,?,?,?,?)").bind(`${e.id}|${e.at}`, e.id, e.name, e.model, e.backdrop, e.symbol, e.price, e.at).run();
  }
}

// ---- remember ----------------------------------------------------------------------------------
test("remember keeps the newest 200 distinct listings of the last 3 hours", async () => {
  const env = makeEnv();
  await remember(env, [ev({ id: "a", minutesAgo: 10 }), ev({ id: "a", minutesAgo: 10 }), ev({ id: "old", minutesAgo: 400 })], NOW);
  let saved = await kvJson(env, "recent", []);
  assert.deepEqual(saved.map((t) => t[0]), ["a"]);                                   // duplicate and 400-minute-old dropped
  await remember(env, Array.from({ length: 250 }, (_, i) => ev({ id: "n" + i, minutesAgo: 1 + (i % 100) })), NOW);
  saved = await kvJson(env, "recent", []);
  assert.equal(saved.length, 200);
  assert.ok(saved.every((t, i) => i === 0 || saved[i - 1][6] >= t[6]));              // newest first
});

test("the per-minute scan feeds /deals", async () => {
  const env = makeEnv();
  mockNetwork({ listings: [action({ id: "x1", price: "60" })] });
  await scan(env, NOW, await fastPortals(env));
  assert.equal((await kvJson(env, "recent", [])).length, 1);
});

// ---- computeDeals ------------------------------------------------------------------------------
test("deals are ranked by discount, model-only comparisons are excluded, small discounts are dropped", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));                      // exact tier: 4 sales
  await seedSales(env, sold(6, "100", { name: "Toy Bear", model: "M2", backdrop: "B2", symbol: "S2" }));
  const lots = [
    ev({ id: "p1", name: "Plush Pepe", price: "55", minutesAgo: 5 }),                 // −45 % exact
    ev({ id: "p2", name: "Plush Pepe", price: "97", minutesAgo: 5 }),                 // −3 % → dropped
    ev({ id: "t1", name: "Toy Bear", model: "M2", backdrop: "Other", symbol: "Other", price: "50", minutesAgo: 5 }),   // −50 % by model only
  ];
  await remember(env, lots, NOW);
  const net = mockNetwork({ listings: [action({ id: "p1", name: "Plush Pepe", price: "55" }), action({ id: "t1", name: "Toy Bear", price: "50" })] });
  const res = await computeDeals(env, NOW, { portals: await fastPortals(env) });
  assert.deepEqual(res.rows.map((r) => r.ev.id), ["p1"]);
  assert.deepEqual(res.rows.map((r) => r.tier), ["exact"]);
  assert.equal(Math.round(res.rows[0].discount), 45);
  assert.ok(res.verified);
});

test("lots that are no longer listed at that price are not shown", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));
  await remember(env, [ev({ id: "p1", name: "Plush Pepe", price: "55" })], NOW);
  mockNetwork({ listings: [action({ id: "p1", name: "Plush Pepe", price: "55" })], listed: () => false });
  const res = await computeDeals(env, NOW, { portals: await fastPortals(env) });
  assert.equal(res.rows.length, 0);
});

test("the result is cached for two minutes; refresh forces a new calculation", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));
  await remember(env, [ev({ id: "p1", name: "Plush Pepe", price: "55" })], NOW);
  const net = mockNetwork({ listings: [action({ id: "p1", name: "Plush Pepe", price: "55" })] });
  const portals = await fastPortals(env);
  await computeDeals(env, NOW, { portals });
  const calls = net.portalsCalls.length;
  await computeDeals(env, NOW + 60e3, { portals });
  assert.equal(net.portalsCalls.length, calls);
  await computeDeals(env, NOW + 60e3, { portals, force: true });
  assert.ok(net.portalsCalls.length > calls);
});

test("with too few remembered lots it tops up from Portals once", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));
  const net = mockNetwork({ listings: [action({ id: "live1", name: "Plush Pepe", price: "50", minutesAgo: 2 })] });
  const res = await computeDeals(env, NOW, { portals: await fastPortals(env) });
  assert.ok(net.portalsCalls.some((u) => u.includes("market/actions")));
  assert.deepEqual(res.rows.map((r) => r.ev.id), ["live1"]);
});

test("the estimate reads sales through the (name, model) index only", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));
  await remember(env, [ev({ id: "p1", name: "Plush Pepe", price: "55" })], NOW);
  mockNetwork({ listings: [action({ id: "p1", name: "Plush Pepe", price: "55" })] });
  env.DB.log.length = 0;
  await computeDeals(env, NOW, { portals: await fastPortals(env) });
  const q = env.DB.log.filter((s) => s.includes("FROM sales"));
  assert.equal(q.length, 1);
  assert.match(q[0], /name=\? AND model=\?/);
});

// ---- screen and command -------------------------------------------------------------------------
test("/deals shows a ranked list with lot buttons, a placeholder first, and refresh", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));
  await kvSetJson(env, "rates", { gram_rub: 80, star_rub: 1.6 });
  await remember(env, [ev({ id: "p1", name: "Plush Pepe", price: "55", number: 42 })], NOW);
  const net = mockNetwork({ listings: [action({ id: "p1", name: "Plush Pepe", price: "55" })] });
  await handleUpdate(env, message("/deals"), NOW);
  const first = net.tgCalls.find((c) => c.method === "sendMessage");
  assert.match(first.payload.text, /Ищу лучшие предложения/);
  const p = lastText(net);
  assert.match(p.text, /Лучшие предложения сейчас/);
  assert.match(p.text, /1\. <b>Plush Pepe<\/b> #42 · <b>−45%<\/b> 🔥/);
  assert.match(p.text, /55 GRAM \(≈2 750 ⭐\) · оценка 100 · 4 прод\./);
  const urls = p.reply_markup.inline_keyboard.flat().filter((b) => b.url);
  assert.equal(urls[0].url, "https://t.me/portals/market?startapp=gift_p1");
  assert.ok(p.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "d:refresh"));
  net.tgCalls.length = 0;
  await handleUpdate(env, callback("d:refresh"), NOW + 30e3);
  assert.ok(net.tgCalls.some((c) => c.method === "editMessageText" && /Лучшие предложения/.test(c.payload.text)));
});

test("/deals with nothing to show says so; any user can use it", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [] });
  await handleUpdate(env, message("/deals"), NOW);
  assert.match(lastText(net).text, /нет лотов с заметной скидкой/);
  await handleUpdate(env, message("/deals", 999), NOW);
  assert.equal(lastText(net).chat_id, 999);
  assert.match(lastText(net).text, /нет лотов с заметной скидкой/);
});

// ---- templates ----------------------------------------------------------------------------------
test("templates: one tap creates the filter; duplicates are refused; popular collections come from sales", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, callback("t:menu"), NOW);
  assert.match(lastText(net).text, /Готовые шаблоны/);
  await handleUpdate(env, callback("t:d30"), NOW);
  assert.deepEqual((await watch.filters(env)).map((f) => [f.discount, f.market, f.name]), [[30, undefined, undefined]]);
  assert.match(lastText(net).text, /Фильтр добавлен: <b>любая коллекция<\/b> · скидка от 30%/);
  await handleUpdate(env, callback("t:d30"), NOW);
  assert.equal((await watch.filters(env)).length, 1);
  assert.match(lastText(net).text, /Такой фильтр уже есть/);
  await handleUpdate(env, callback("t:any30"), NOW);
  assert.equal((await watch.filters(env)).at(-1).market, "any");
  await kvSetJson(env, "popular", ["Plush Pepe", "Toy Bear"]);
  const [, kb] = await watch.templatesScreen(env);
  assert.deepEqual(kb.flat().filter((b) => /−20%/.test(b.text)).map((b) => b.text), ["Plush Pepe −20%", "Toy Bear −20%"]);
  await handleUpdate(env, callback("t:p:1"), NOW);
  assert.deepEqual((await watch.filters(env)).at(-1), { id: (await watch.filters(env)).at(-1).id, name: "Toy Bear", discount: 20 });
  await handleUpdate(env, callback("t:p:99"), NOW);                               // unknown index: back to the menu
  assert.match(lastText(net).text, /Готовые шаблоны/);
});

test("a template filter alerts on discounted lots only, cheaply", async () => {
  const env = makeEnv();
  await seedSales(env, sold(4, "100", { name: "Plush Pepe" }));
  await handleUpdate(env, callback("t:d30"), NOW);
  const net = mockNetwork({ listings: [action({ id: "cheap", price: "60", minutesAgo: 1 }), action({ id: "fair", price: "95", minutesAgo: 1 })] });
  env.DB.log.length = 0;
  assert.equal((await scan(env, NOW, await fastPortals(env))).sent, 1);
  assert.match(net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options?.show_above_text).payload.text, /<b>60 GRAM<\/b>/);
  assert.equal(env.DB.log.filter((s) => /FROM sales WHERE name=\? AND model=\?/.test(s)).length, 1);   // one lookup for both lots
});

test("popular collections are computed with the periodic cleanup", async () => {
  const env = makeEnv();
  mockNetwork({});
  await seedSales(env, [...sold(5, "10", { name: "Plush Pepe" }), ...sold(2, "10", { name: "Toy Bear" })]);
  await scan(env, NOW, await fastPortals(env));
  assert.deepEqual(await kvJson(env, "popular", []), ["Plush Pepe", "Toy Bear"]);
});

test("home screen and filters list offer templates and deals; empty list nudges to templates", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/start"), NOW);
  const home = lastText(net);
  assert.match(home.text, /Шаблонов/);
  const cbs = home.reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  assert.ok(cbs.includes("m:deals") && cbs.includes("t:menu"));
  await handleUpdate(env, message("/watch"), NOW);
  assert.match(lastText(net).text, /Проще всего начать с «⚡ Шаблонов»/);
  await handleUpdate(env, message("/templates"), NOW);
  assert.match(lastText(net).text, /Готовые шаблоны/);
});

test("Star Notepad #49276: five Red Cover sales alone cannot imply an 81% discount", async () => {
  const {estimate, evaluate} = await import("../src/valuation.js");
  const lot = {id:"49276", name:"Star Notepad", model:"Red Cover", backdrop:"Aquamarine", symbol:"Bottlenose", price:7.49, type:"listing", at:NOW};
  const sales = Array.from({length:5}, (_,i)=>({...lot,id:String(i),backdrop:"Other",price:40,at:NOW-3600000}));
  assert.equal(estimate(lot,sales,NOW),null);
  assert.equal(evaluate(lot,sales,30,NOW),null);
  const comparable = sales.map(s=>({...s,backdrop:lot.backdrop,price:7.5}));
  assert.equal(estimate(lot,comparable,NOW).value,7.5);
  assert.equal(estimate(lot,comparable.map(s=>({...s,id:"same"})),NOW),null);
});
