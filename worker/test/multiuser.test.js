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
  await kvSetJson(env, "user_cap", 2);                                                             // owner + one more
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
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM sent_u WHERE uid=999").first()).n, 0);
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
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM sent_u WHERE uid=?").bind(OWNER).first()).n, 1);
  assert.equal(await countUsers(env), 1);
});
