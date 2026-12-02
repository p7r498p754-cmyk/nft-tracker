import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER, TGS } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import * as watch from "../src/watch.js";
import { kvGet, kvSet, kvSetJson, kvJson } from "../src/db.js";
import { cardText, giftSlug } from "../src/card.js";

const runScan = async (env, now = NOW) => scan(env, now, await fastPortals(env));
const FRAG_PHOTO = "https://nft.fragment.com/gift/plushpepe-42.medium.jpg";
const methods = (net) => net.tgCalls.map((c) => c.method).filter((m) => m !== "answerCallbackQuery");
const lastText = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload.text;

// ---- animation -------------------------------------------------------------------------------
test("alerts show the animated gift above the card, then reuse the uploaded sticker", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO })], tgs: { "plushpepe-42": TGS } });
  await watch.add(env, "Plush Pepe");
  assert.equal((await runScan(env)).sent, 1);
  assert.deepEqual(methods(net), ["sendSticker", "sendMessage"]);
  assert.equal(net.tgCalls[0].payload.sticker, "<upload>");
  assert.match(net.tgCalls[1].payload.text, /Подарок найден/);
  assert.equal(net.tgCalls[1].payload.reply_markup.inline_keyboard[0][0].text, "Открыть на Portals ↗");
  assert.ok(await kvGet(env, "tgs:plushpepe-42"));
  // second time: the sticker goes by file_id, no new download
  net.tgCalls.length = 0;
  const before = net.tgsCalls.length;
  await watch.example(env, "Plush Pepe", OWNER, await fastPortals(env), NOW);
  assert.equal(net.tgCalls[0].method, "sendSticker");
  assert.match(net.tgCalls[0].payload.sticker, /^FILE_/);
  assert.equal(net.tgsCalls.length, before);
});

test("no animation available → photo card; animation off → photo card", async () => {
  let env = makeEnv();
  let net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO })] });          // .tgs missing (404)
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  assert.deepEqual(methods(net), ["sendPhoto"]);

  env = makeEnv();
  net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO })], tgs: { "plushpepe-42": TGS } });
  await watch.add(env, "Plush Pepe");
  await handleUpdate(env, callback("s:media:photo"), NOW);
  net.tgCalls.length = 0;
  await runScan(env);
  assert.deepEqual(methods(net), ["sendPhoto"]);
});

test("a too large or non-gzip animation is not uploaded", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO })], tgs: { "plushpepe-42": new Uint8Array(70 * 1024).fill(0x1f) } });
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  assert.deepEqual(methods(net), ["sendPhoto"]);
});

test("giftSlug finds the animation for Portals and Fragment lots", () => {
  assert.equal(giftSlug({ market: "portals", photo: FRAG_PHOTO }), "plushpepe-42");
  assert.equal(giftSlug({ market: "fragment", id: "luckylocket-3005" }), "luckylocket-3005");
  assert.equal(giftSlug({ market: "portals", photo: "https://cdn.portals.tg/p.png" }), null);
});

// ---- card ------------------------------------------------------------------------------------
test("card shows rarity, collection floor, estimate and time", async () => {
  const env = makeEnv();
  const sales = [1, 2, 3].map((i) => action({ id: "s" + i, price: "100", type: "buy", minutesAgo: 60 * i }));
  const net = mockNetwork({ purchases: sales, floors: { plushpepe: "80" },
    listings: [action({ price: "60", rarity: { model: 1.5, backdrop: 2, symbol: 0.5 } })] });
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  const c = net.tgCalls.find((x) => x.method === "sendPhoto").payload.caption;
  assert.match(c, /Фон: <b>Dusty Rose<\/b> · 2%/);
  assert.match(c, /Модель: <b>Pepe with Heart<\/b> · 1.5%/);
  assert.match(c, /Узор: <b>Coconut<\/b> · 0.5%/);
  assert.match(c, /Мин\. цена коллекции: 80 GRAM \(−25%\)/);
  assert.match(c, /Оценка по 3 продажам: 100 GRAM \(−40%\)/);
  assert.match(c, /🏪 Portals · 🕒 5 мин назад/);
});

test("card text without extra data stays clean", () => {
  const t = cardText({ market: "fragment", name: "Lucky Locket", number: "7", price: 1250, model: "", backdrop: "", symbol: "" }, {});
  assert.match(t, /💰 <b>1 250 TON<\/b>\n/);
  assert.doesNotMatch(t, /Мин\. цена|Оценка|🕒/);
});

// ---- pause, settings, home -------------------------------------------------------------------
test("⏸ under a card pauses alerts for an hour without touching the card", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  await watch.add(env, "Plush Pepe");
  await handleUpdate(env, callback("c:pause"), NOW);
  assert.ok(!net.tgCalls.some((c) => c.method === "editMessageText"));
  assert.match(net.tgCalls.find((c) => c.method === "answerCallbackQuery").payload.text, /Пауза на 1 час/);
  assert.equal((await runScan(env)).sent, 0);                         // paused
  await kvSet(env, "pause_until", 0);                                   // pause lifted
  mockNetwork({ listings: [action(), action({ id: "g2", minutesAgo: 0 })] });
  // g1 appeared during the pause and is not delivered as a late batch; g2 is new and is delivered.
  assert.equal((await runScan(env, NOW + 61e3)).sent, 1);
});

test("pause ends on time and new lots come again", async () => {
  const env = makeEnv();
  mockNetwork({ listings: [] });
  await watch.add(env, "Plush Pepe");
  await kvSet(env, "pause_until", NOW + 60e3);
  mockNetwork({ listings: [action({ minutesAgo: 0 })] });
  assert.equal((await runScan(env, NOW + 2 * 60e3)).sent, 1);
});

test("settings: media mode, notifications, pause buttons", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/settings"), NOW);
  assert.match(lastText(net), /Как показывать подарок: <b>🎞 Стикер над карточкой<\/b>/);
  await handleUpdate(env, callback("s:media:preview"), NOW);
  assert.match(lastText(net), /Теперь: 🪟 Превью Telegram/);
  assert.equal(await kvGet(env, "media"), "preview");
  await handleUpdate(env, callback("s:media:bogus"), NOW);                 // not offered: ignored
  assert.equal(await kvGet(env, "media"), "preview");
  await handleUpdate(env, callback("s:pause:180"), NOW);
  assert.match(lastText(net), /Пауза на 3 ч/);
  assert.ok(Number(await kvGet(env, "pause_until")) > NOW);
  await handleUpdate(env, callback("s:pause:0"), NOW);
  assert.equal(Number(await kvGet(env, "pause_until")), 0);
  await handleUpdate(env, callback("s:notify"), NOW);
  assert.equal(await kvGet(env, "active"), "0");
  await handleUpdate(env, callback("s:pause:999"), NOW);                // not offered: ignored
  assert.equal(Number(await kvGet(env, "pause_until")), 0);
});

test("home screen summarises the bot; /start turns notifications back on", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action()] });
  await kvSet(env, "active", "0");
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  await handleUpdate(env, message("/start"), NOW + 60e3);
  const t = lastText(net);
  assert.match(t, /Уведомления снова включены/);
  assert.match(t, /Фильтров: <b>1<\/b>/);
  assert.match(t, /Portals ✅ · Fragment 💤/);
  assert.match(t, /Последняя проверка: 1 мин назад/);
});

test("free text without a pending question returns to the menu", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("привет"), NOW);
  assert.match(lastText(net), /Выберите действие кнопками/);
});

// ---- filters list: edit, pause, delete -------------------------------------------------------
test("edit a filter in the editor and save it in place", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await watch.add(env, "Plush Pepe | до 100");
  const [{ id }] = await watch.filters(env);
  await handleUpdate(env, callback("f:edit:" + id), NOW);
  assert.match(lastText(net), /Фильтр №1/);
  await watch.onCallback(env, "wf:p:50");
  const [text] = await watch.onCallback(env, "wf:save");
  assert.match(text, /Изменения сохранены/);
  const items = await watch.filters(env);
  assert.equal(items.length, 1);
  assert.deepEqual([items[0].id, items[0].max, items[0].name], [id, "50", "Plush Pepe"]);
});

test("a paused filter sends nothing; resuming brings it back", async () => {
  const env = makeEnv();
  mockNetwork({ listings: [action()] });
  await watch.add(env, "Plush Pepe");
  const [{ id }] = await watch.filters(env);
  await handleUpdate(env, callback("f:pause:" + id), NOW);
  assert.equal((await watch.filters(env))[0].paused, true);
  assert.equal((await runScan(env)).sent, 0);
  await handleUpdate(env, callback("f:pause:" + id), NOW);
  assert.equal((await runScan(env, NOW + 61e3)).sent, 1);
});

test("delete from the list; unknown ids are handled", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await watch.add(env, "Plush Pepe");
  const [{ id }] = await watch.filters(env);
  await handleUpdate(env, callback("f:del:" + id), NOW);
  assert.equal((await watch.filters(env)).length, 0);
  assert.match(lastText(net), /Удалён/);
  await handleUpdate(env, callback("f:del:nope"), NOW);
  assert.match(lastText(net), /уже нет/);
});

test("card buttons open filters in a new message instead of replacing the card", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, callback("c:filters"), NOW);
  assert.ok(net.tgCalls.some((c) => c.method === "sendMessage"));
  assert.ok(!net.tgCalls.some((c) => c.method === "editMessageText"));
});

// ---- editor: search, price, model ------------------------------------------------------------
const CAT = { collections: ["Plush Pepe", "Pet Snake", "Toy Bear"], allBackdrops: ["Amber"], backdropsBy: {},
  symbols: { "Pet Snake": ["Bowtie", "Moon"] }, models: { "Pet Snake": ["Autumn", "Black Mamba"] } };

test("search: type part of a name and pick from the matches", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  await handleUpdate(env, callback("wf:find:nft"), NOW);
  assert.match(lastText(net), /Напишите часть названия/);
  await handleUpdate(env, message("snak"), NOW);
  const call = net.tgCalls.filter((c) => c.method === "sendMessage").at(-1).payload;
  assert.match(call.text, /найдено 1/);
  const pick = call.reply_markup.inline_keyboard[1][0];
  assert.equal(pick.text, "Pet Snake");
  await handleUpdate(env, callback(pick.callback_data), NOW);
  assert.equal((await watch.draftOf(env)).name, "Pet Snake");
});

test("custom price: typed number is saved, garbage is refused", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, callback("wf:pcustom"), NOW);
  await handleUpdate(env, message("12,5"), NOW);
  assert.equal((await watch.draftOf(env)).max, "12.5");
  await handleUpdate(env, callback("wf:pcustom"), NOW);
  await handleUpdate(env, message("дёшево"), NOW);
  assert.match(lastText(net), /положительным числом/);
  await handleUpdate(env, callback("wf:pcustom"), NOW);
  await handleUpdate(env, message("/start"), NOW);                       // a command cancels the question
  assert.equal(await kvGet(env, "await"), "null");
});

test("price presets and the selected mark", async () => {
  const env = makeEnv();
  mockNetwork({});
  await watch.onCallback(env, "wf:p:25");
  const [, kb] = await watch.onCallback(env, "wf:price");
  assert.ok(kb.flat().some((b) => b.text === "✅ до 25"));
  await watch.onCallback(env, "wf:p:0");
  assert.equal((await watch.draftOf(env)).max, undefined);
});

test("models need a collection first, then come from the catalog; picking a collection clears model and pattern", async () => {
  const env = makeEnv({ CATALOG: CAT });
  mockNetwork({});
  let [text] = await watch.onCallback(env, "wf:list:mdl:0");
  assert.match(text, /Сначала выберите коллекцию/);
  await kvSetJson(env, "watch_draft", { name: "Pet Snake" });
  let kb;
  [text, kb] = await watch.onCallback(env, "wf:list:mdl:0");
  assert.deepEqual(kb.slice(1, -2).flat().map((b) => b.text), ["Autumn", "Black Mamba"]);
  await watch.onCallback(env, "wf:pick:mdl:1");
  await watch.onCallback(env, "wf:list:sym:0");
  await watch.onCallback(env, "wf:pick:sym:0");
  assert.deepEqual([(await watch.draftOf(env)).model, (await watch.draftOf(env)).symbol], ["Black Mamba", "Bowtie"]);
  [, kb] = await watch.onCallback(env, "wf:list:mdl:0");
  assert.ok(kb.flat().some((b) => b.text === "✅ Black Mamba"));
  await watch.onCallback(env, "wf:list:nft:0");
  await watch.onCallback(env, "wf:pick:nft:0");                         // Pet Snake → Plush Pepe order: sorted
  const d = await watch.draftOf(env);
  assert.equal(d.model, undefined);
  assert.equal(d.symbol, undefined);
});

test("model filters match lots", async () => {
  const env = makeEnv();
  mockNetwork({ listings: [action({ model: "Autumn" }), action({ id: "g2", model: "Other" })] });
  await kvSetJson(env, "watch_filters", [{ id: "a", name: "Plush Pepe", model: "autumn" }]);
  assert.equal((await runScan(env)).sent, 1);
});

// ---- Telegram link preview mode --------------------------------------------------------------
test("preview mode attaches Telegram's gift card to the message, above the text", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO, name: "Pet Snake", id: "x1", number: 157702 })] });
  await kvSet(env, "media", "preview");
  await watch.add(env, "Pet Snake");
  assert.equal((await runScan(env)).sent, 1);
  assert.deepEqual(methods(net), ["sendMessage"]);                      // one message: no separate sticker
  const p = net.tgCalls[0].payload;
  assert.deepEqual(p.link_preview_options, { url: "https://t.me/nft/PetSnake-157702", show_above_text: true, prefer_large_media: true });
  assert.match(p.text, /Подарок найден/);
  assert.equal(net.tgsCalls.length, 0);
});

test("preview mode falls back to the photo when Telegram refuses the link or there is no number", async () => {
  const env = makeEnv();
  let net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO, number: 7 })], tgFail: { sendMessage: { code: 400, description: "bad link" } } });
  await kvSet(env, "media", "preview");
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  assert.ok(net.tgCalls.some((c) => c.method === "sendPhoto"));

  const env2 = makeEnv();
  net = mockNetwork({ listings: [action({ photo: FRAG_PHOTO, number: "" })] });
  await kvSet(env2, "media", "preview");
  await watch.add(env2, "Plush Pepe");
  await runScan(env2);
  assert.deepEqual(methods(net), ["sendPhoto"]);
});

test("nftUrl builds the Telegram gift link from name and number", async () => {
  const { nftUrl } = await import("../src/card.js");
  assert.equal(nftUrl({ name: "Plush Pepe", number: "727" }), "https://t.me/nft/PlushPepe-727");
  assert.equal(nftUrl({ name: "Durov's Cap", id: "durovscap-12" }), "https://t.me/nft/DurovsCap-12");
  assert.equal(nftUrl({ name: "Plush Pepe" }), null);
});

test("the old animation on/off setting is still honoured until a mode is picked", async () => {
  const { mediaMode } = await import("../src/card.js");
  const env = makeEnv();
  await kvSet(env, "animation", "0");
  assert.equal(await mediaMode(env), "photo");
  await kvSet(env, "media", "preview");
  assert.equal(await mediaMode(env), "preview");
});
