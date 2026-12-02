import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import { addAlert, alertsOf, checkAlerts, parseAlert } from "../src/pricealerts.js";
import { buildDigest, digestCfg, maybeDigest, logSent } from "../src/digest.js";
import { kvGet, kvSet, kvJson, kvSetJson } from "../src/db.js";
import { parseEvent } from "../src/portals.js";
import { drain } from "../src/outbox.js";

const CAT = { collections: ["Plush Pepe", "Pet Snake", "Toy Bear", "Plush Bear"], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} };
const last = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload;
const sent = (net, re) => net.tgCalls.filter((c) => c.method === "sendMessage" && re.test(c.payload.text));
const flush = (env) => drain(env, 100, NOW + 1);
const runScan = async (env, now = NOW) => scan(env, now, await fastPortals(env));

// ---- parsing ----------------------------------------------------------------------------------
test("parseAlert understands names, prices and direction words", async () => {
  const env = makeEnv({ CATALOG: CAT });
  assert.deepEqual(await parseAlert(env, "Plush Pepe 6000"), { name: "Plush Pepe", price: 6000, dir: "below" });
  assert.deepEqual(await parseAlert(env, "plush pepe ниже 5 999,5".replace(" 999", "999")), { name: "Plush Pepe", price: 5999.5, dir: "below" });
  assert.deepEqual(await parseAlert(env, "Pet Snake выше 8"), { name: "Pet Snake", price: 8, dir: "above" });
  assert.deepEqual(await parseAlert(env, "pet snake > 8"), { name: "Pet Snake", price: 8, dir: "above" });
  assert.equal((await parseAlert(env, "snake 7")).name, "Pet Snake");                       // unique partial match
  assert.match((await parseAlert(env, "plush 7")).error, /несколько: Plush Pepe, Plush Bear/);
  assert.match((await parseAlert(env, "Nothing 5")).error, /Не нашёл/);
  assert.match((await parseAlert(env, "Plush Pepe")).error, /название коллекции и цену/);
  assert.match((await parseAlert(env, "Plush Pepe -5")).error, /название коллекции и цену|положительным/);
});

// ---- alerts -----------------------------------------------------------------------------------
test("an alert fires once when the floor crosses the threshold, then re-arms when the price leaves the zone", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 6200 } });
  assert.match((await addAlert(env, "Plush Pepe 6000")).text, /Алерт создан.*Сейчас минимальная цена: 6 ?200/s);
  assert.equal(await checkAlerts(env, NOW, OWNER), 0);                                     // 6200 > 6000: nothing yet
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5900 } });
  assert.equal(await checkAlerts(env, NOW, OWNER), 1);
  await flush(env);
  const m = last(net);
  assert.match(m.text, /Алерт на цену/);
  assert.match(m.text, /Plush Pepe<\/b>: минимальная цена <b>5 ?900 GRAM/);
  assert.equal(await checkAlerts(env, NOW + 1, OWNER), 0);                                 // no repeat while it stays low
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 6100 } });
  assert.equal(await checkAlerts(env, NOW + 2, OWNER), 0);
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5800 } });
  assert.equal(await checkAlerts(env, NOW + 3, OWNER), 1);                                 // re-armed after leaving the zone
});

test("an alert whose condition already holds waits for the price to leave and come back; 'above' works", async () => {
  const env = makeEnv({ CATALOG: CAT });
  mockNetwork({});
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5000, petsnake: 9 } });
  const res = await addAlert(env, "Plush Pepe 6000");
  assert.match(res.text, /Условие уже выполнено/);
  assert.equal(await checkAlerts(env, NOW, OWNER), 0);
  await addAlert(env, "Pet Snake выше 8");
  assert.equal(await checkAlerts(env, NOW, OWNER), 0);                                     // already above 8: armed=false
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 7000, petsnake: 7 } });
  await checkAlerts(env, NOW + 1, OWNER);                                                  // both left their zones → re-armed
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5500, petsnake: 8.5 } });
  assert.equal(await checkAlerts(env, NOW + 2, OWNER), 2);
});

test("the alert message links to the cheapest known lot of the collection", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 7000 } });
  await addAlert(env, "Plush Pepe 6000");
  await kvSetJson(env, "recent", [["cheap-id", "Plush Pepe", "M", "B", "S", 5950, NOW - 60e3, "9"], ["dear-id", "Plush Pepe", "M", "B", "S", 9000, NOW - 60e3, "8"]]);
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5950 } });
  await checkAlerts(env, NOW, OWNER);
  await flush(env);
  const url = last(net).reply_markup.inline_keyboard[0][0].url;
  assert.equal(url, "https://t.me/portals/market?startapp=gift_cheap-id");
});

test("a failed delivery keeps the alert armed and retries; the screens create and remove alerts", async () => {
  const env = makeEnv({ CATALOG: CAT });
  let net = mockNetwork({ tgFail: { sendMessage: { code: 500, description: "down" } } });
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 7000 } });
  await addAlert(env, "Plush Pepe 6000");
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5000 } });
  assert.equal(await checkAlerts(env, NOW, OWNER), 1);                                     // queued
  await flush(env);                                                                         // delivery fails: the message stays queued
  net = mockNetwork({});
  await drain(env, 100, NOW + 120e3);
  assert.equal(sent(net, /Алерт на цену/).length, 1);                                       // retried and delivered once

  await handleUpdate(env, callback("pa:new"), NOW);
  assert.match(last(net).text, /Напишите коллекцию и цену/);
  await handleUpdate(env, message("Pet Snake 7"), NOW);
  assert.match(last(net).text, /Алерт создан/);
  assert.equal((await alertsOf(env)).length, 2);
  await handleUpdate(env, callback("pa:new"), NOW);
  await handleUpdate(env, message("Nothing 7"), NOW);                                       // mistake: asks again, keeps waiting
  assert.match(last(net).text, /Не нашёл/);
  await handleUpdate(env, message("Toy Bear 3"), NOW);
  assert.equal((await alertsOf(env)).length, 3);
  const id = (await alertsOf(env))[0].id;
  await handleUpdate(env, callback("pa:del:" + id), NOW);
  assert.equal((await alertsOf(env)).length, 2);
  await handleUpdate(env, message("/alert Pet Snake выше 9"), NOW);
  assert.equal((await alertsOf(env)).length, 3);
  await handleUpdate(env, message("/alert"), NOW);
  assert.match(last(net).text, /Алерты на цену/);
});

test("the scan checks alerts, but not during quiet hours or a pause", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ floors: { plushpepe: 7000 } });
  await runScan(env);                                                                       // loads floors
  await addAlert(env, "Plush Pepe 6000");
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5000 } });
  await kvSet(env, "pause_until", NOW + 3600e3);
  await runScan(env, NOW + 61e3);
  assert.equal(sent(net, /Алерт на цену/).length, 0);
  await kvSet(env, "pause_until", 0);
  await runScan(env, NOW + 122e3);
  assert.equal(sent(net, /Алерт на цену/).length, 1);
});

// ---- daily summary -----------------------------------------------------------------------------
async function seedSales(env, name, n, price, now = NOW) {
  for (let i = 0; i < n; i++) {
    const e = parseEvent(action({ id: name + i, name, price, type: "buy", minutesAgo: 30 + i }));
    await env.DB.prepare("INSERT OR IGNORE INTO sales VALUES (?,?,?,?,?,?,?,?)").bind(e.id, e.id, e.name, e.model, e.backdrop, e.symbol, e.price, e.at).run();
  }
}

test("the summary lists deliveries, the most traded collections, price movers and the best deals", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ listings: [action({ id: "p1", name: "Plush Pepe", price: "55" })] });
  await seedSales(env, "Plush Pepe", 6, "100");
  await seedSales(env, "Pet Snake", 2, "8");
  await logSent(env, NOW - 3600e3); await logSent(env, NOW - 7200e3); await logSent(env, NOW - 3 * 86400e3);
  await kvSetJson(env, "floors", { at: NOW, map: { plushpepe: 5000, petsnake: 9, toybear: 10 } });
  await kvSetJson(env, "floors_prev", { at: NOW - 86400e3, map: { plushpepe: 6000, petsnake: 8, toybear: 10.1 } });
  await kvSetJson(env, "recent", [["p1", "Plush Pepe", "Pepe with Heart", "Dusty Rose", "Coconut", 55, NOW - 5 * 60e3, "7"]]);
  const [text, kb] = await buildDigest(env, await fastPortals(env), NOW);
  assert.match(text, /Сводка за сутки/);
  assert.match(text, /Уведомлений по вашим фильтрам: <b>2<\/b>/);
  assert.match(text, /Продаж на Portals за 24 часа: <b>8<\/b>/);
  assert.match(text, /1\. Plush Pepe — 6 прод\., от 100 GRAM/);
  assert.match(text, /▼ Plush Pepe −17% → 5 ?000 GRAM/);
  assert.match(text, /▲ Pet Snake \+13% → 9 GRAM/);
  assert.doesNotMatch(text, /Toy Bear/);                                                    // 1 % move: not shown
  assert.match(text, /Лучшие предложения сейчас[\s\S]*Plush Pepe #7 · −45%/);
  assert.ok(kb.flat().some((b) => b.url?.includes("gift_p1")));
  assert.equal((await kvJson(env, "floors_prev", null)).map.plushpepe, 5000);               // tomorrow's baseline
});

test("without yesterday's prices the movers block is skipped; empty markets still give a clean summary", async () => {
  const env = makeEnv({ CATALOG: CAT });
  mockNetwork({});
  const [text] = await buildDigest(env, await fastPortals(env), NOW);
  assert.match(text, /Продаж на Portals за 24 часа: <b>0<\/b>/);
  assert.doesNotMatch(text, /Минимальные цены за сутки|Самые активные|Лучшие предложения/);
});

test("the summary is sent once a day at the chosen hour (UTC+6), never in quiet hours or during a pause", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await kvSetJson(env, "digest", { on: true, hour: 9 });
  const at = (h, m = 0) => Date.parse(`2026-11-30T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`) - 6 * 3600e3 + 0;   // local h:m at UTC+6
  const portals = await fastPortals(env);
  assert.equal(await maybeDigest(env, portals, at(8, 59), OWNER), false);                   // too early
  await kvSetJson(env, "quiet", { from: 8, to: 10 });
  assert.equal(await maybeDigest(env, portals, at(9, 5), OWNER), false);                    // quiet hours
  await kvSet(env, "quiet", "null");
  assert.equal(await maybeDigest(env, portals, at(9, 5), OWNER, { paused: true }), false);  // paused
  assert.equal(await maybeDigest(env, portals, at(9, 6), OWNER), true);
  assert.equal(await maybeDigest(env, portals, at(9, 7), OWNER), false);                    // already sent today
  await flush(env);
  assert.equal(sent(net, /Сводка за сутки/).length, 1);
  assert.equal(await maybeDigest(env, portals, at(9, 6) + 86400e3, OWNER), true);           // next day
  assert.equal(await maybeDigest(env, portals, at(23, 30) + 2 * 86400e3, OWNER), false);    // not at night
});

test("summary settings: hour presets, off/on, send now; /digest and the scan use them", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  assert.deepEqual(await digestCfg(env), { on: false, hour: 9 });                           // tests start with it off
  await handleUpdate(env, callback("g:menu"), NOW);
  assert.match(last(net).text, /Сейчас: <b>выключена<\/b>/);
  await handleUpdate(env, callback("g:hour:12"), NOW);
  assert.deepEqual(await digestCfg(env), { on: true, hour: 12 });
  await handleUpdate(env, callback("g:hour:5"), NOW);                                        // not offered: ignored
  assert.equal((await digestCfg(env)).hour, 12);
  await handleUpdate(env, callback("g:off"), NOW);
  assert.equal((await digestCfg(env)).on, false);
  await handleUpdate(env, callback("g:now"), NOW);
  assert.match(last(net).text, /Сводка за сутки/);
  await handleUpdate(env, message("/digest"), NOW);
  assert.match(last(net).text, /Сводка за сутки/);
  await handleUpdate(env, message("/settings"), NOW);
  assert.match(last(net).text, /Ежедневная сводка: <b>выключена<\/b>/);
});

test("the scan delivers the summary at the chosen hour, counting earlier deliveries", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "digest", { on: true, hour: 9 });
  const MORNING = Date.parse("2026-11-30T03:30:00Z");                                       // 09:30 at UTC+6
  await logSent(env, MORNING - 5 * 3600e3);                                                  // two cards sent overnight
  await logSent(env, MORNING - 4 * 3600e3);
  const net = mockNetwork({});
  await runScan(env, MORNING);
  assert.equal(sent(net, /Сводка за сутки/).length, 1);
  assert.match(sent(net, /Сводка за сутки/)[0].payload.text, /Уведомлений по вашим фильтрам: <b>2<\/b>/);
  await runScan(env, MORNING + 61e3);
  assert.equal(sent(net, /Сводка за сутки/).length, 1);                                      // once a day
});

test("every delivered card is logged for the summary", async () => {
  const env = makeEnv({ CATALOG: CAT });
  mockNetwork({ listings: [action({ id: "x", number: 3, minutesAgo: 1 })] });
  await (await import("../src/watch.js")).add(env, "Plush Pepe");
  assert.equal((await runScan(env)).sent, 1);
  assert.equal((await kvJson(env, "sent_log", [])).length, 1);
});

test("home and help mention the new features", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/start"), NOW);
  assert.ok(last(net).reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "pa:menu"));
  await handleUpdate(env, message("/help"), NOW);
  assert.match(last(net).text, /\/alert Plush Pepe 6000/);
  assert.match(last(net).text, /Ежедневная сводка/);
});
