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
  const p = net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options).payload;
  assert.match(p.text, /Пример уведомления — это реальный лот/);
  for (const part of ["🎯 <b>Подарок найден</b>", "<b>Pet Snake</b> #777", "<b>9.5 GRAM</b>", "Фон: <b>Amber</b>", "Модель: <b>Rainbow</b>", "Узор: <b>Moon</b>"]) assert.ok(p.text.includes(part), part);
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
  assert.match(net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options).payload.text, /Pet Snake/);
  const [, kb] = await watch.menu(env);
  assert.ok(kb.flat().some((b) => b.callback_data === "watch:example"));
  net.tgCalls.length = 0;
  await handleUpdate(env, callback("watch:example"), NOW);
  assert.ok(net.tgCalls.some((c) => c.method === "sendMessage" && c.payload.link_preview_options));
});

test("a new user can try an example too", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [snake()] });
  await handleUpdate(env, message("/example", 999), NOW);
  assert.equal(net.sent().at(-1).payload.chat_id, 999);
});

test("example shows Stars when rates are known", async () => {
  const env = makeEnv();
  await kvSetJson(env, "rates", { gram_rub: 80, star_rub: 1.6 });
  const net = mockNetwork({ listings: [snake({ price: "10" })] });
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  assert.match(net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options).payload.text, /<b>10 (?:<tg-emoji emoji-id="9002">💎<\/tg-emoji> )?GRAM<\/b> \(≈500 (?:<tg-emoji emoji-id="9001">)?⭐(?:<\/tg-emoji>)?\)/);
});

const urlOf = (net) => net.tgCalls.filter((c) => c.method === "sendMessage" && c.payload.reply_markup).at(-1).payload.reply_markup.inline_keyboard[0][0].url;

test("the Portals button links to the lot", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [snake({ id: "11111111-2222-3333-4444-555555555555" })] });
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  assert.equal(urlOf(net), "https://t.me/portals/market?startapp=gift_11111111-2222-3333-4444-555555555555");
});

test("alerts use the same lot link", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ id: "abc-1" })] });
  await watch.add(env, "Plush Pepe");
  const { scan } = await import("../src/scan.js");
  const { fastPortals } = await import("./helpers.js");
  await scan(env, NOW, await fastPortals(env));
  assert.equal(urlOf(net), "https://t.me/portals/market?startapp=gift_abc-1");
});

test("/link shows, sets, validates and resets the lot link format", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [snake({ id: "zz9" })] });
  const last = () => net.sent().at(-1).payload.text;
  await handleUpdate(env, message("/link"), NOW);
  assert.match(last(), /startapp=gift_\{id\}/);
  await handleUpdate(env, message("/link https://t.me/portals/market?startapp={id}x{id}"), NOW);
  assert.match(last(), /ровно один/);
  await handleUpdate(env, message("/link http://t.me/portals?startapp={id}"), NOW);
  assert.match(last(), /https/);
  await handleUpdate(env, message("/link https://evil.example/{id}"), NOW);
  assert.match(last(), /Разрешены только/);
  await handleUpdate(env, message("/link https://t.me/portals/market?startapp=nft_{id}"), NOW);
  assert.match(last(), /Сохранил/);
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  assert.equal(urlOf(net), "https://t.me/portals/market?startapp=nft_zz9");
  await handleUpdate(env, message("/link reset"), NOW);
  net.tgCalls.length = 0;
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  assert.equal(urlOf(net), "https://t.me/portals/market?startapp=gift_zz9");
});

test("only the owner can change the link format", async () => {
  const env = makeEnv();
  mockNetwork({});
  await handleUpdate(env, message("/link https://t.me/x/{id}", 999), NOW);
  assert.equal(await (await import("../src/db.js")).kvGet(env, "link_template", ""), "");
});

test("a sale-based example gets the number (for the gift card) from the gift details", async () => {
  const env = makeEnv();
  await env.DB.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)").bind("k1", "old-1", "Pet Snake", "Black Mamba", "Desert Sand", "Bowtie", 7.91, NOW - 3600e3).run();
  const net = mockNetwork({ listings: [action()], extraSearch: { "old-1": { photo_url: "https://cdn.portals.tg/snake.png", external_collection_number: 157702, price: "7.91" } } });
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  const p = net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options).payload;
  assert.equal(p.link_preview_options.url, "https://t.me/nft/PetSnake-157702");     // the number from the gift details builds the card
  assert.match(p.text, /<b>Pet Snake<\/b> #157702/);
  assert.match(p.text, /по последней продаже/);
});

test("a sale-based example still works when gift details are unavailable", async () => {
  const env = makeEnv();
  await env.DB.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)").bind("k1", "old-1", "Pet Snake", "Black Mamba", "Desert Sand", "Bowtie", 7.91, NOW - 3600e3).run();
  const net = mockNetwork({ listings: [action()] });
  await handleUpdate(env, message("/example Pet Snake"), NOW);
  assert.match(net.sent().at(-1).payload.text, /<b>7\.91 GRAM<\/b>/);
  assert.equal(net.sent().at(-1).payload.link_preview_options.is_disabled, true);   // no number → plain text card
});
