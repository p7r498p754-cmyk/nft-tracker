import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import * as watch from "../src/watch.js";
import { kvGet, kvSet, kvSetJson, kvJson } from "../src/db.js";
import { cardText, nftUrl } from "../src/card.js";

const runScan = async (env, now = NOW) => scan(env, now, await fastPortals(env));
const FRAG_PHOTO = "https://nft.fragment.com/gift/plushpepe-42.medium.jpg";
const methods = (net) => net.tgCalls.map((c) => c.method).filter((m) => m !== "answerCallbackQuery" && m !== "getStickerSet");
const lastText = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload.text;

// ---- Telegram gift card (preview) ------------------------------------------------------------
test("an alert is ONE message with Telegram's gift card attached above the text", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ name: "Pet Snake", id: "x1", number: 157702 })] });
  await watch.add(env, "Pet Snake");
  assert.equal((await runScan(env)).sent, 1);
  assert.deepEqual(methods(net), ["sendMessage"]);                       // no separate sticker or photo
  const p = net.tgCalls.find((c) => c.method === "sendMessage").payload;
  assert.deepEqual(p.link_preview_options, { url: "https://t.me/nft/PetSnake-157702", show_above_text: true, prefer_large_media: true });
  assert.match(p.text, /Подарок найден/);
  assert.equal(p.reply_markup.inline_keyboard[0][0].text, "Открыть на Portals ↗");
  assert.equal(net.tgsCalls.length, 0);
});

test("without a gift number, or if Telegram refuses the link, the card still arrives as text", async () => {
  let env = makeEnv();
  let net = mockNetwork({ listings: [action({ number: "" })] });
  await watch.add(env, "Plush Pepe");
  assert.equal((await runScan(env)).sent, 1);
  assert.equal(net.tgCalls.find((c) => c.method === "sendMessage").payload.link_preview_options.is_disabled, true);        // plain text, previews off

  env = makeEnv();
  net = mockNetwork({ listings: [action({ number: 7 })], tgFail: { sendMessage: { code: 400, description: "bad link" } } });
  await watch.add(env, "Plush Pepe");
  await runScan(env);                                                   // refused → text fallback, also refused here: error is reported
  assert.ok(net.tgCalls.filter((c) => c.method === "sendMessage").length >= 2);
});

test("nftUrl builds the Telegram gift link from name and number", () => {
  assert.equal(nftUrl({ name: "Plush Pepe", number: "727" }), "https://t.me/nft/PlushPepe-727");
  assert.equal(nftUrl({ market: "fragment", name: "Durov's Cap", id: "durovscap-12" }), "https://t.me/nft/DurovsCap-12");
  assert.equal(nftUrl({ market: "portals", name: "Plush Pepe", id: "9f1c-0000-1234567890" }), null);   // never from a Portals id
  assert.equal(nftUrl({ name: "Plush Pepe" }), null);
});

// ---- card ------------------------------------------------------------------------------------
test("card shows rarity, collection floor, estimate and time", async () => {
  const env = makeEnv();
  const sales = [1, 2, 3].map((i) => action({ id: "s" + i, price: "100", type: "buy", minutesAgo: 60 * i }));
  const net = mockNetwork({ purchases: sales, floors: { plushpepe: "80" },
    listings: [action({ price: "60", rarity: { model: 1.5, backdrop: 2, symbol: 0.5 } })] });
  await watch.add(env, "Plush Pepe");
  await runScan(env);
  const c = net.tgCalls.find((x) => x.method === "sendMessage" && x.payload.link_preview_options).payload.text;
  assert.match(c, /Фон: <b>Dusty Rose<\/b> · 2%/);
  assert.match(c, /Модель: <b>Pepe with Heart<\/b> · 1.5%/);
  assert.match(c, /Узор: <b>Coconut<\/b> · 0.5%/);
  assert.match(c, /Мин\. цена коллекции: 80 GRAM \(−25%\)/);
  assert.match(c, /Оценка по 3 продажам: 100 GRAM \(−40%\)/);
  assert.match(c, /🏪 Portals · 🕒 5 мин назад/);
});

test("card text without extra data stays clean", () => {
  const t = cardText({ market: "fragment", name: "Lucky Locket", number: "7", price: 1250, model: "", backdrop: "", symbol: "" }, {});
  assert.match(t, /<b>1 250 TON<\/b>\n/);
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

test("settings: notifications and pause buttons; no picture-mode choice any more", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/settings"), NOW);
  const screen = net.tgCalls.filter((c) => c.method === "sendMessage").at(-1).payload;
  assert.doesNotMatch(screen.text, /Стикер|Фото|Как показывать подарок/);
  assert.ok(!screen.reply_markup.inline_keyboard.flat().some((b) => /media|anim/.test(b.callback_data)));
  await handleUpdate(env, callback("s:pause:180"), NOW);
  assert.match(lastText(net), /Пауза на 3 ч/);
  assert.ok(Number(await kvGet(env, "pause_until")) > NOW);
  await handleUpdate(env, callback("s:pause:0"), NOW);
  assert.equal(Number(await kvGet(env, "pause_until")), 0);
  await handleUpdate(env, callback("s:notify"), NOW);
  assert.equal(await kvGet(env, "active"), "0");
  await handleUpdate(env, callback("s:pause:999"), NOW);                // not offered: ignored
  assert.equal(Number(await kvGet(env, "pause_until")), 0);
  await handleUpdate(env, callback("s:media:photo"), NOW);              // the old button does nothing
  assert.equal(await kvGet(env, "media", ""), "");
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

test("exact price alone, optional collection, retry and switch to ceiling", async () => {
  const env = makeEnv();
  const tap = data => watch.onCallback(env, data);
  await tap("wf:new");
  await tap("wf:exact");
  await watch.onText(env, "-1");
  await watch.onText(env, "12,50");
  await tap("wf:save");
  const [f] = await watch.filters(env);
  assert.equal(f.exact, "12.5");
  const lot = { market: "portals", name: "Pet Snake", price: 12.5 };
  assert.ok(watch.matchesBasic(lot, f));
  for (const price of [12.49, 12.51]) assert.ok(!watch.matchesBasic({ ...lot, price }, f));
  assert.ok(watch.matchesBasic(lot, { ...f, name: lot.name }));
  assert.ok(!watch.matchesBasic(lot, { ...f, name: "Plush Pepe" }));
  await watch.onFilterAction(env, "f:edit:" + f.id);
  await tap("wf:p:25");
  await tap("wf:save");
  const [edited] = await watch.filters(env);
  assert.equal(edited.exact, undefined);
  assert.equal(edited.max, "25");
});
