import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import { computeDeals, remember } from "../src/deals.js";
import { isQuiet, quietOf, mutedList, flushNight } from "../src/prefs.js";
import * as watch from "../src/watch.js";
import { kvGet, kvSet, kvJson, kvSetJson } from "../src/db.js";
import { parseEvent } from "../src/portals.js";
import { drain } from "../src/outbox.js";

const CAT = { collections: ["Plush Pepe", "Toy Bear", "Durov's Cap"], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} };
const toast = (net) => net.tgCalls.filter((c) => c.method === "answerCallbackQuery").at(-1)?.payload.text ?? "";
const lastText = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload;
const runScan = async (env, now = NOW) => scan(env, now, await fastPortals(env));
const MSK_NIGHT = Date.parse("2026-11-30T19:00:00Z");     // 01:00 at UTC+6
const MORNING = Date.parse("2026-11-30T03:00:00Z");       // 09:00 at UTC+6
const alertCalls = (net) => net.tgCalls.filter((c) => c.method === "sendMessage" && c.payload.link_preview_options?.show_above_text);

// ---- buttons under a card ----------------------------------------------------------------------
test("➕ Следить: creates a plain collection filter once, answers with a toast, leaves the card alone", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await handleUpdate(env, callback("c:w:plushpepe"), NOW);
  assert.match(toast(net), /Слежу за Plush Pepe/);
  assert.deepEqual((await watch.filters(env)).map((f) => f.name), ["Plush Pepe"]);
  assert.ok(!net.tgCalls.some((c) => c.method === "editMessageText"));
  await handleUpdate(env, callback("c:w:plushpepe"), NOW);
  assert.match(toast(net), /Уже слежу/);
  assert.equal((await watch.filters(env)).length, 1);
  await handleUpdate(env, callback("c:w:durovscap"), NOW);                // names with punctuation resolve by slug
  assert.equal((await watch.filters(env)).at(-1).name, "Durov's Cap");
  await handleUpdate(env, callback("c:w:nonsense"), NOW);
  assert.match(toast(net), /Не нашёл/);
});

test("🔕 Скрыть: the collection gets no alerts and no deals; ➕ Следить brings it back", async () => {
  const env = makeEnv({ CATALOG: CAT });
  let net = mockNetwork({ listings: [action({ id: "a", minutesAgo: 1 })] });
  await watch.add(env, "Plush Pepe");
  await handleUpdate(env, callback("c:m:plushpepe"), NOW);
  assert.match(toast(net), /Plush Pepe скрыта/);
  assert.deepEqual(await mutedList(env), ["Plush Pepe"]);
  assert.equal((await runScan(env)).sent, 0);
  // deals skip it too
  for (let i = 0; i < 4; i++) {
    const e = parseEvent(action({ id: "s" + i, price: "100", type: "buy", minutesAgo: 60 * (i + 1) }));
    await env.DB.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)").bind(e.id, e.id, e.name, e.model, e.backdrop, e.symbol, e.price, e.at).run();
  }
  await remember(env, [parseEvent(action({ id: "p1", price: "50", minutesAgo: 2 }))], NOW);
  assert.equal((await computeDeals(env, NOW, { portals: await fastPortals(env) })).rows.length, 0);
  // following the collection un-hides it
  await handleUpdate(env, callback("c:w:plushpepe"), NOW);
  assert.deepEqual(await mutedList(env), []);
  net = mockNetwork({ listings: [action({ id: "b", minutesAgo: 1 })] });
  assert.equal((await runScan(env, NOW + 61e3)).sent, 1);
});

test("hidden collections screen lists them and restores one on tap; settings show the counts", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await handleUpdate(env, callback("c:m:plushpepe"), NOW);
  await handleUpdate(env, callback("c:m:toybear"), NOW);
  await handleUpdate(env, message("/settings"), NOW);
  assert.match(lastText(net).text, /Скрытые коллекции: <b>2<\/b>/);
  await handleUpdate(env, callback("x:menu"), NOW);
  const kb = lastText(net).reply_markup.inline_keyboard.flat();
  assert.deepEqual(kb.filter((b) => /Показывать/.test(b.text)).map((b) => b.callback_data), ["x:un:plushpepe", "x:un:toybear"]);
  await handleUpdate(env, callback("x:un:plushpepe"), NOW);
  assert.deepEqual(await mutedList(env), ["Toy Bear"]);
  assert.match(lastText(net).text, /снова показывается/);
});

test("card buttons ignore strangers", async () => {
  const env = makeEnv({ CATALOG: CAT });
  mockNetwork({});
  await handleUpdate(env, callback("c:m:plushpepe", 999), NOW);
  await handleUpdate(env, callback("c:w:plushpepe", 999), NOW);
  assert.deepEqual(await mutedList(env), []);
  assert.equal((await watch.filters(env)).length, 0);
});

// ---- quiet hours ---------------------------------------------------------------------------------
test("isQuiet handles windows across midnight and the time zone", async () => {
  const env = makeEnv();
  await kvSetJson(env, "quiet", { from: 23, to: 7 });
  assert.equal(await isQuiet(env, MSK_NIGHT), true);                    // 01:00 local
  assert.equal(await isQuiet(env, MORNING), false);                     // 09:00 local
  await kvSet(env, "tz", "3");
  assert.equal(await isQuiet(env, Date.parse("2026-11-30T21:30:00Z")), true);   // 00:30 at UTC+3
  assert.equal(await isQuiet(env, Date.parse("2026-11-30T12:00:00Z")), false);
  await kvSetJson(env, "quiet", { from: 13, to: 15 });
  assert.equal(await isQuiet(env, Date.parse("2026-11-30T11:00:00Z")), true);   // 14:00 at UTC+3, same-day window
  await kvSet(env, "quiet", "null");
  assert.equal(await isQuiet(env, MSK_NIGHT), false);
});

test("settings buttons and /quiet set, change and clear the quiet hours and the zone", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, callback("q:menu"), NOW);
  assert.match(lastText(net).text, /Сейчас: <b>выключены<\/b>/);
  await handleUpdate(env, callback("q:set:0:8"), NOW);
  assert.deepEqual(await quietOf(env), { from: 0, to: 8 });
  assert.match(lastText(net).text, /00:00–08:00 \(UTC\+6\)/);
  await handleUpdate(env, callback("q:tz:-1"), NOW);
  assert.equal(await kvGet(env, "tz"), "5");
  await handleUpdate(env, message("/quiet 22-7"), NOW);
  assert.deepEqual(await quietOf(env), { from: 22, to: 7 });
  await handleUpdate(env, message("/quiet 25-7"), NOW);
  assert.match(lastText(net).text, /от 0 до 23/);
  assert.deepEqual(await quietOf(env), { from: 22, to: 7 });
  await handleUpdate(env, message("/quiet off"), NOW);
  assert.equal(await quietOf(env), null);
  await handleUpdate(env, callback("q:set:5:5"), NOW);                  // nonsense: ignored
  assert.equal(await quietOf(env), null);
});

test("during quiet hours nothing is sent; in the morning one summary lists lots that are still for sale", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "quiet", { from: 23, to: 7 });
  await watch.add(env, "Plush Pepe");
  const lots = [action({ id: "n1", price: "50", number: 11, minutesAgo: 3 }), action({ id: "n2", price: "55", number: 12, minutesAgo: 2 })];
  const lotsAt = (t) => lots.map((a) => ({ ...a, created_at: new Date(t - 2 * 60e3).toISOString() }));
  let net = mockNetwork({ listings: lotsAt(MSK_NIGHT) });
  assert.equal((await runScan(env, MSK_NIGHT)).sent, 0);
  assert.equal(alertCalls(net).length, 0);
  assert.equal((await kvJson(env, "night", [])).length, 2);
  // morning: one of the two was sold meanwhile
  net = mockNetwork({ listings: lotsAt(MSK_NIGHT), listed: (a) => a.nft.id === "n1" });
  await runScan(env, MORNING);
  const summary = net.tgCalls.filter((c) => c.method === "sendMessage").at(-1).payload;
  assert.match(summary.text, /Пока шли тихие часы/);
  assert.match(summary.text, /подошло лотов: <b>2<\/b>, ещё продаётся: <b>1<\/b>/);
  assert.match(summary.text, /1\. <b>Plush Pepe<\/b> #11/);
  assert.doesNotMatch(summary.text, /#12/);
  assert.ok(summary.reply_markup.inline_keyboard.flat().some((b) => b.url?.includes("gift_n1")));
  assert.deepEqual(await kvJson(env, "night", []), []);
  net.tgCalls.length = 0;
  await runScan(env, MORNING + 61e3);
  assert.equal(net.tgCalls.filter((c) => /Пока шли/.test(c.payload?.text ?? "")).length, 0);   // sent once
});

test("a pause postpones the summary; lots seen at night are never alerted again later", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "quiet", { from: 23, to: 7 });
  await watch.add(env, "Plush Pepe");
  const lot = { ...action({ id: "n1", price: "50", number: 11 }), created_at: new Date(MORNING - 5 * 60e3).toISOString() };
  mockNetwork({ listings: [lot] });
  await kvSetJson(env, "night", [["portals", "n1", "Plush Pepe", "M", "B", "S", 50, MORNING - 3600e3, "11", ""]]);
  await kvSet(env, "pause_until", MORNING + 3600e3);
  let net = mockNetwork({ listings: [lot] });
  await runScan(env, MORNING);
  assert.equal(net.tgCalls.filter((c) => /Пока шли/.test(c.payload?.text ?? "")).length, 0);
  assert.equal((await kvJson(env, "night", [])).length, 1);             // kept for after the pause
  await kvSet(env, "pause_until", 0);
  net = mockNetwork({ listings: [lot] });
  await runScan(env, MORNING + 61e3);
  assert.equal(net.tgCalls.filter((c) => /Пока шли/.test(c.payload?.text ?? "")).length, 1);
});

test("the morning summary hides collections muted in the meantime and survives a failed check", async () => {
  const env = makeEnv({ CATALOG: CAT });
  await kvSetJson(env, "night", [["portals", "n1", "Plush Pepe", "M", "B", "S", 50, MORNING - 3600e3, "11", ""],
                                 ["fragment", "luckylocket-1", "Toy Bear", "", "", "", 20, MORNING - 3600e3, "1", "https://fragment.com/gift/luckylocket-1"]]);
  await kvSetJson(env, "muted", ["Toy Bear"]);
  const net = mockNetwork({ listings: [action({ id: "n1" })], portalsStatus: 500 });       // verification fails → shown unverified
  assert.equal(await flushNight(env, await fastPortals(env), MORNING, OWNER), 1);
  await drain(env, 10, MORNING);
  const text = net.tgCalls.filter((c) => c.method === "sendMessage").at(-1).payload.text;
  assert.match(text, /Plush Pepe/);
  assert.doesNotMatch(text, /Toy Bear/);
});

test("help and settings mention the new features", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/help"), NOW);
  assert.match(lastText(net).text, /Следить за коллекцией/);
  assert.match(lastText(net).text, /\/quiet 23-7/);
  await handleUpdate(env, message("/settings"), NOW);
  assert.match(lastText(net).text, /Тихие часы: <b>выключены<\/b>/);
  const cbs = lastText(net).reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  assert.ok(cbs.includes("q:menu") && cbs.includes("x:menu"));
});
