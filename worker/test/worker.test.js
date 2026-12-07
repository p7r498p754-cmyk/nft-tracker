import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER } from "./helpers.js";
import { forUser } from "../src/db.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import * as watch from "../src/watch.js";
import { kvGet } from "../src/db.js";
import worker from "../src/index.js";

const runScan = async (env, now = NOW) => scan(env, now, await fastPortals(env));
const last = (net) => net.sent().at(-1).payload;

test("scan sends the card from the mockup once", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  await watch.add(env, "Plush Pepe");
  const rep = await runScan(env);
  assert.equal(rep.sent, 1);
  const p = net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options).payload;
  assert.equal(p.chat_id, OWNER);
  for (const part of ["🎯 <b>Подарок найден</b>", "<b>Plush Pepe</b> #42", "<b>125 GRAM</b>", "Фон: <b>Dusty Rose</b>",
    "Модель: <b>Pepe with Heart</b>", "Узор: <b>Coconut</b>", "🏪 Portals"]) assert.ok(p.text.includes(part), part);
  assert.equal(p.reply_markup.inline_keyboard[0][0].text, "Открыть на Portals ↗");
  assert.deepEqual(p.reply_markup.inline_keyboard[1].map((b) => b.callback_data), ["c:w:plushpepe", "c:m:plushpepe"]);
  assert.equal(p.reply_markup.inline_keyboard[2][0].callback_data, "c:filters");
  assert.equal((await runScan(env, NOW + 61e3)).sent, 0);   // never twice
  assert.equal(net.sent().length, 1);
});

test("card shows the approximate price in Stars when rates are known", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  const { kvSetJson } = await import("../src/db.js");
  await kvSetJson(env, "rates", { gram_rub: 80, star_rub: 1.6 });          // 50 stars per GRAM
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  assert.match(net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options).payload.text, /<b>125 (?:<tg-emoji emoji-id="9002">💎<\/tg-emoji> )?GRAM<\/b> \(≈6 250 (?:<tg-emoji emoji-id="9001">)?⭐(?:<\/tg-emoji>)?\)/);
});

test("StarPrice rates are stored by the scan", async () => {
  const env = makeEnv();
  mockNetwork({});
  const orig = globalThis.fetch;
  globalThis.fetch = async (u, i) => String(u).includes("starprice.net")
    ? new Response(JSON.stringify({ gifts: [{ name: "Toy Bear" }], rates: { gram_rub: 80.34, star_rub: 1.4 } })) : orig(u, i);
  await runScan(env);
  const { kvJson } = await import("../src/db.js");
  assert.equal((await kvJson(env, "rates", null)).gram_rub, 80.34);
});

test("filters: attributes, max price, other collections", async () => {
  const env = makeEnv();
  mockNetwork({ listings: [action(), action({ id: "g2", backdrop: "Black" }), action({ id: "g3", name: "Toy Bear" }),
    action({ id: "g4", price: "300" })] });
  await watch.add(env, "plush pepe | фон dusty rose | до 150");
  assert.equal((await runScan(env)).sent, 1);
});

test("sold lots and stale lots are not announced", async () => {
  const env = makeEnv();
  mockNetwork({ listings: [action(), action({ id: "old", minutesAgo: 600 })], listed: () => false });
  await watch.add(env, "Plush Pepe");
  assert.equal((await runScan(env)).sent, 0);
});

test("no filters means silence; stopped bot stays silent", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  assert.equal((await runScan(env)).sent, 0);
  await watch.add(env, "Plush Pepe");
  await handleUpdate(env, message("/stop"), NOW);
  net.tgCalls.length = 0;
  assert.equal((await runScan(env, NOW + 61e3)).sent, 0);
});

test("price drop of the same gift is a new alert", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  net.tgCalls.length = 0;
  mockNetwork({ listings: [action({ price: "110", minutesAgo: 1 })] });
  assert.equal((await runScan(env, NOW + 61e3)).sent, 1);
});

test("flood is capped", async () => {
  const env = makeEnv();
  mockNetwork({ listings: Array.from({ length: 20 }, (_, i) => action({ id: "g" + i })) });
  await watch.add(env, "Plush Pepe");
  assert.equal((await runScan(env)).sent, 20);
});

test("discount filter uses recent sales as the estimate", async () => {
  const env = makeEnv();
  const sales = [1, 2, 3].map((i) => action({ id: "s" + i, price: "100", type: "buy", minutesAgo: 60 * i }));
  mockNetwork({ purchases: sales, listings: [action({ price: "60" }), action({ id: "g2", price: "95" })] });
  await watch.onCallback(env, "wf:d:30");
  await watch.onCallback(env, "wf:save");
  const rep = await runScan(env);
  assert.equal(rep.sent, 1);
});

test("Portals errors are recorded; repeated failures warn the owner once", async () => {
  const env = makeEnv();
  const net = mockNetwork({ portalsStatus: 401 });
  let rep;
  for (let i = 0; i < 5; i++) rep = await runScan(env, NOW + i * 61e3);
  assert.match(rep.error, /401/);
  assert.equal(net.sent().filter((c) => c.payload.text.includes("Мониторинг недоступен")).length, 1);
  await runScan(env, NOW + 6 * 61e3);
  assert.equal(net.sent().filter((c) => c.payload.text.includes("Мониторинг недоступен")).length, 1);
});

test("Cloudflare block gets an honest message", async () => {
  const env = makeEnv();
  mockNetwork({ portalsStatus: 403 });
  const rep = await runScan(env);
  assert.match(rep.error, /403/);
});

test("scan lock prevents overlapping runs", async () => {
  const env = makeEnv();
  mockNetwork({});
  await runScan(env);
  const { kvSet } = await import("../src/db.js");
  await kvSet(env, "scan_lock", NOW);
  assert.deepEqual(await runScan(env, NOW + 10e3), { skipped: "busy" });
});

// ---- bot ---------------------------------------------------------------------------------
test("commands; every person has their own filters", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/watch Plush Pepe | до 150"), NOW);
  assert.match(last(net).text, /Фильтр сохранён/);
  await handleUpdate(env, message("/watch"), NOW);
  assert.match(last(net).text, /Plush Pepe<\/b> · до 150/);
  await handleUpdate(env, message("/watch Toy Bear", 999), NOW);
  assert.equal(last(net).chat_id, 999);
  assert.equal((await watch.filters(env)).length, 1);                       // the owner's list is untouched
  assert.equal((await watch.filters(forUser(env, 999))).length, 1);         // the newcomer has their own
  await handleUpdate(env, message("/id", 999), NOW);
  assert.match(last(net).text, /<code>999<\/code>/);
});

test("buttons: delete a filter, strangers ignored, spinner always cleared", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await watch.add(env, "Plush Pepe");
  const [{ id }] = await watch.filters(env);
  await handleUpdate(env, callback("watch:del:" + id, 999), NOW);
  assert.equal((await watch.filters(env)).length, 1);
  assert.ok(net.tgCalls.some((c) => c.method === "answerCallbackQuery"));
  await handleUpdate(env, callback("watch:del:" + id), NOW);
  assert.equal((await watch.filters(env)).length, 0);
});

test("editor: five buttons, pickers, save", async () => {
  const env = makeEnv();
  mockNetwork({});
  await watch.learn(env, [
    { name: "Plush Pepe", backdrop: "Amber", symbol: "Moon" }, { name: "Plush Pepe", backdrop: "Black", symbol: "Coconut" },
    { name: "Toy Bear", backdrop: "Red", symbol: "Star" }]);
  const [, kb] = await watch.onCallback(env, "wf:home");
  assert.deepEqual(kb.slice(0, 4).flat().map((b) => b.text), ["🎁 НФТ", "🧩 Модель", "🎨 Фон", "🔹 Узор", "Цена · GRAM", "📉 Скидка", "🏪 Маркет"]);
  let [text, k] = await watch.onCallback(env, "wf:list:nft:0");
  assert.deepEqual(k.slice(1, -2).flat().map((b) => b.text), ["Plush Pepe", "Toy Bear"]);
  await watch.onCallback(env, "wf:pick:nft:0");
  [text, k] = await watch.onCallback(env, "wf:list:sym:0");
  assert.deepEqual(k.slice(1, -2).flat().map((b) => b.text), ["Coconut", "Moon"]);
  await watch.onCallback(env, "wf:pick:sym:1");
  await watch.onCallback(env, "wf:d:30");
  [text] = await watch.onCallback(env, "wf:save");
  assert.match(text, /Plush Pepe<\/b> · узор Moon · скидка от 30%/);
  assert.match((await watch.onCallback(env, "wf:save"))[0], /хотя бы одно условие/);
  assert.match((await watch.onCallback(env, "wf:m:telegram"))[0], /пока не подключён/);
  assert.doesNotMatch((await watch.onCallback(env, "wf:m:fragment"))[0], /пока не подключён/);
});

test("picker pagination", async () => {
  const env = makeEnv();
  await watch.learn(env, Array.from({ length: 30 }, (_, i) => ({ name: "A", backdrop: `Color ${String(i).padStart(2, "0")}` })));
  const [, kb] = await watch.onCallback(env, "wf:list:bd:2");
  assert.ok(kb.at(-2).some((b) => b.text === "3/3"));
  assert.equal(kb.slice(1, -2).flat().length, 6);
});

test("parse rejects unsafe or empty filters", () => {
  for (const t of ["*", "Pepe | цвет красный", "Pepe | до abc", "Pepe | до -1"]) assert.throws(() => watch.parse(t));
  assert.equal(watch.parse("* | до 5").name, "");
});

// ---- webhook -----------------------------------------------------------------------------
test("webhook requires the secret token; refusals are final (200), a temporary failure is retried (500)", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  const req = (body, secret) => new Request("https://w.example/", { method: "POST", body: JSON.stringify(body),
    headers: secret ? { "x-telegram-bot-api-secret-token": secret } : {} });
  assert.equal((await worker.fetch(req(message("/help"), "wrong"), env)).status, 403);
  assert.equal((await worker.fetch(req(message("/help")), env)).status, 403);
  assert.equal((await worker.fetch(req({ ...message("/help"), update_id: 1 }, "s3cret"), env)).status, 200);
  assert.match(last(net).text, /Как пользоваться/);
  mockNetwork({ tgFail: { sendMessage: { code: 400, description: "chat not found" } } });       // Telegram refused: retrying cannot help
  assert.equal((await worker.fetch(req({ ...message("/help"), update_id: 2 }, "s3cret"), env)).status, 200);
  assert.equal((await worker.fetch(new Request("https://w.example/"), env)).status, 200);
});

test("a temporary failure is answered 500 and the retried update runs exactly once; a handled update is never run again", async () => {
  const env = makeEnv();
  const req = (n, text) => new Request("https://w.example/", { method: "POST", body: JSON.stringify({ ...message(text), update_id: n }),
    headers: { "x-telegram-bot-api-secret-token": "s3cret" } });
  const net = mockNetwork({ tgFail: { sendMessage: { code: 502, description: "bad gateway" } } });
  assert.equal((await worker.fetch(req(10, "/help"), env)).status, 500);       // Telegram will deliver update 10 again
  const ok = mockNetwork({});
  assert.equal((await worker.fetch(req(10, "/help"), env)).status, 200);        // the retry succeeds
  assert.equal(ok.sent().filter((m) => /Как пользоваться/.test(m.payload.text)).length, 1);
  assert.equal((await worker.fetch(req(10, "/help"), env)).status, 200);        // a duplicate delivery of the same update
  assert.equal(ok.sent().filter((m) => /Как пользоваться/.test(m.payload.text)).length, 1);   // still only one reply
});

test("an update that keeps failing is dropped after three deliveries instead of looping forever", async () => {
  const env = makeEnv();
  const req = () => new Request("https://w.example/", { method: "POST", body: JSON.stringify({ ...message("/help"), update_id: 20 }),
    headers: { "x-telegram-bot-api-secret-token": "s3cret" } });
  mockNetwork({ tgFail: { sendMessage: { code: 502, description: "bad gateway" } } });
  assert.equal((await worker.fetch(req(), env)).status, 500);
  assert.equal((await worker.fetch(req(), env)).status, 500);
  assert.equal((await worker.fetch(req(), env)).status, 200);                   // retry budget spent
  assert.equal((await worker.fetch(req(), env)).status, 200);                   // and it is not processed again
  const lost = env.DB.raw.prepare("SELECT kind, reason, payload FROM dead_letters").all();   // the loss is journaled, not silent
  assert.equal(lost.length, 1);
  assert.equal(lost[0].kind, "update");
  assert.match(lost[0].payload, /"update_id":20/);
});

test("status command reports the last cycle", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  await runScan(env);
  await handleUpdate(env, message("/status"), NOW + 120e3);
  assert.match(last(net).text, /Проверка 2 мин назад/);
  assert.ok(Number(await kvGet(env, "scan_lock")) <= NOW + 1000);   // the lock is not released by a second write: it expires on its own
});

test("the Worker creates its own tables on first use", async () => {
  const env = makeEnv({ emptyDB: true });
  const net = mockNetwork({ listings: [action()] });
  await handleUpdate(env, message("/watch Plush Pepe"), NOW);
  assert.match(net.sent().at(-1).payload.text, /Фильтр сохранён/);
  assert.equal((await scan(env, NOW, await fastPortals(env))).sent, 1);
});
