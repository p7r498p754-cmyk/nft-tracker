import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import * as watch from "../src/watch.js";
import { kvSetJson } from "../src/db.js";

const snake = (extra = {}) => action({ id: "ps1", name: "Pet Snake", model: "Rainbow", backdrop: "Amber", symbol: "Moon", price: "9.5", number: 777, ...extra });

test("/example shows a real current lot, marked as an example and not stored as sent", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action(), snake()] });
  await handleUpdate(env, message("/example pet snake"), NOW);
  const p = net.tgCalls.find((c) => c.method === "sendPhoto").payload;
  assert.match(p.caption, /Пример уведомления — это реальный лот/);
  for (const part of ["🎯 <b>Подарок найден</b>", "<b>Pet Snake</b> #777", "<b>9.5 GRAM</b>", "Фон: Amber", "Модель: Rainbow", "Узор: Moon"]) assert.ok(p.caption.includes(part), part);
  assert.equal(p.chat_id, OWNER);
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM sent").first()).n, 0);
});

test("/example falls back to the latest recorded sale when no lot is listed", async () => {
  const env = makeEnv();
  await env.DB.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)").bind("k1", "s1", "Pet Snake", "Rainbow", "Amber", "Moon", 8, NOW - 3600e3).run();
  const net = mockNetwork({ listings: [action()] });
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  const m = net.sent().at(-1).payload;
  assert.match(m.text, /по последней продаже/);
  assert.match(m.text, /<b>8 GRAM<\/b>/);
});

test("/example for an unknown collection says so", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  await handleUpdate(env, message("/example No Such Gift"), NOW);
  assert.match(net.sent().at(-1).payload.text, /нет данных/);
});

test("without a name /example uses the first filter's collection; the menu has the button", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [snake()] });
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Pet Snake" }]);
  await handleUpdate(env, message("/example"), NOW);
  assert.match(net.tgCalls.find((c) => c.method === "sendPhoto").payload.caption, /Pet Snake/);
  const [, kb] = await watch.menu(env);
  assert.equal(kb[0][1].callback_data, "watch:example");
  net.tgCalls.length = 0;
  await handleUpdate(env, callback("watch:example"), NOW);
  assert.ok(net.tgCalls.some((c) => c.method === "sendPhoto"));
});

test("strangers cannot trigger examples", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [snake()] });
  await handleUpdate(env, message("/example", 999), NOW);
  assert.match(net.sent().at(-1).payload.text, /закрытом режиме/);
  assert.equal(net.portalsCalls.length, 0);
});

test("example shows Stars when rates are known", async () => {
  const env = makeEnv();
  await kvSetJson(env, "rates", { gram_rub: 80, star_rub: 1.6 });
  const net = mockNetwork({ listings: [snake({ price: "10" })] });
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  assert.match(net.tgCalls.find((c) => c.method === "sendPhoto").payload.caption, /10 GRAM \(≈500 ⭐\)/);
});
