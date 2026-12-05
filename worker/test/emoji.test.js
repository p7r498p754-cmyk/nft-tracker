import test from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork } from "./helpers.js";
import { cardText } from "../src/card.js";
import { emojiMap, stripEmoji, resetEmojiCache } from "../src/emoji.js";
import { deliver } from "../src/card.js";

const ev = { name: "Snoop Dogg", number: 5, price: 100, market: "portals", id: "x", at: 1 };
const rates = { gram_rub: 10, star_rub: 2 };

test("confirmed gift and Stars get custom emoji; ids come from getStickerSet and are cached", async () => {
  const env = makeEnv(); const net = mockNetwork({ emoji: true });
  const m = await emojiMap(env);
  assert.equal(m.gifts["Snoop Dogg"], "5436006606078769970");
  assert.equal(m.star, "9001");
  assert.equal(m.gifts["Low Rider"], undefined);                          // not present in the set -> no id
  await emojiMap(env);
  resetEmojiCache(); await emojiMap(env);                                   // second isolate: read from kv
  assert.equal(net.tgCalls.filter((c) => c.method === "getStickerSet").length, 2);
  const t = cardText(ev, { rates, emoji: m });
  assert.match(t, /<tg-emoji emoji-id="5436006606078769970">🎁<\/tg-emoji> <b>Snoop Dogg<\/b> #5/);
  assert.match(t, /<b>100 <tg-emoji emoji-id="9002">💎<\/tg-emoji> GRAM<\/b> \(≈500 <tg-emoji emoji-id="9001">⭐<\/tg-emoji>\)/);
});

test("unconfirmed gift or unavailable sets give ordinary emoji", async () => {
  const env = makeEnv(); mockNetwork({ tgFail: { getStickerSet: { code: 400, description: "STICKERSET_INVALID" } } });
  const m = await emojiMap(env);
  assert.equal(m.ok, false);
  const t = cardText({ ...ev, name: "Plush Pepe" }, { rates, emoji: m });
  assert.doesNotMatch(t, /tg-emoji/);
  assert.match(t, /^🎯 <b>Подарок найден<\/b>\n🎁 <b>Plush Pepe<\/b>/);
});

test("if Telegram rejects custom emoji the card is resent with ordinary emoji", async () => {
  const env = makeEnv(); const net = mockNetwork({ emoji: true });
  const text = cardText(ev, { rates, emoji: await emojiMap(env) });
  let n = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    if (String(u).endsWith("/sendMessage") && JSON.parse(i.body).text.includes("tg-emoji") && n++ < 5)
      return new Response(JSON.stringify({ ok: false, description: "Bad Request: can't parse entities: DOCUMENT_INVALID" }), { status: 400 });
    return orig(u, i);
  };
  await deliver(env, 1, { ...ev, number: 5 }, { text, keyboard: [] });
  globalThis.fetch = orig;
  const sent = net.tgCalls.filter((c) => c.method === "sendMessage").at(-1).payload.text;
  assert.equal(sent, stripEmoji(text));
  assert.doesNotMatch(sent, /tg-emoji/);
  assert.match(sent, /🎁 <b>Snoop Dogg<\/b>/);
});

import { buildCatalog } from "../scripts/build-catalog.mjs";
import * as watch from "../src/watch.js";
import { tg } from "../src/telegram.js";

const cat = () => buildCatalog({ collections: [{ name: "Snoop Dogg", short_name: "snoopdogg" }, { name: "Mystery Box", short_name: "mysterybox" },
  { name: "Low Rider", short_name: "lowrider" }] }, { models: [] }, { floorPrices: {} });
const flat = (kb) => kb.slice(1, -2).flat();

test("filter wizard: confirmed collections get icon_custom_emoji_id, others only the name; layout and callbacks unchanged", async () => {
  const env = makeEnv({ CATALOG: cat() }); mockNetwork({ emoji: true });
  const [, kb] = await watch.onCallback(env, "wf:list:nft:0");
  const b = flat(kb);
  assert.deepEqual(b.map((x) => x.text), ["Low Rider", "Mystery Box", "Snoop Dogg"]);
  assert.equal(b[0].icon_custom_emoji_id, undefined);                      // Low Rider: confirmed, but absent from this (mock) set
  assert.match(b[2].icon_custom_emoji_id, /^\d+$/);
  assert.equal(b[2].icon_custom_emoji_id, "5436006606078769970");
  assert.equal(b[1].icon_custom_emoji_id, undefined);
  assert.deepEqual(b.map((x) => x.callback_data), ["wf:pick:nft:0", "wf:pick:nft:1", "wf:pick:nft:2"]);
  assert.equal(kb[1].length, 2);                                            // still two per row
  const [t2] = await watch.onCallback(env, "wf:pick:nft:2");                // choosing still works
  assert.match(t2, /Snoop Dogg/);
});

test("filter wizard without custom emoji available: names only", async () => {
  const env = makeEnv({ CATALOG: cat() }); mockNetwork({});
  const [, kb] = await watch.onCallback(env, "wf:list:nft:0");
  assert.ok(flat(kb).every((x) => x.icon_custom_emoji_id === undefined));
});

test("a keyboard with button icons rejected by Telegram is resent without icons", async () => {
  const env = makeEnv(); const net = mockNetwork();
  const orig = globalThis.fetch;
  globalThis.fetch = async (u, i) => String(u).endsWith("/sendMessage") && String(i.body).includes("icon_custom_emoji_id")
    ? new Response(JSON.stringify({ ok: false, description: "Bad Request: BUTTON_ICON_INVALID" }), { status: 400 }) : orig(u, i);
  await tg(env, "sendMessage", { chat_id: 1, text: "x", reply_markup: { inline_keyboard: [[{ text: "A", callback_data: "a", icon_custom_emoji_id: "5" }]] } });
  globalThis.fetch = orig;
  const last = net.tgCalls.at(-1).payload.reply_markup.inline_keyboard[0][0];
  assert.deepEqual(last, { text: "A", callback_data: "a" });
});

test("a cached answer made for an older confirmed list is not reused", async () => {
  const { kvSetJson } = await import("../src/db.js");
  const env = makeEnv(); const net = mockNetwork({ emoji: true });
  await kvSetJson(env, "emoji_map", { at: Date.now(), ok: true, star: "1", gifts: {} });   // old format, no signature
  const m = await emojiMap(env);
  assert.equal(m.star, "9001");
  assert.equal(net.tgCalls.filter((c) => c.method === "getStickerSet").length, 2);
});

import GIFT_MAP from "../src/gift_emoji_map.json" with { type: "json" };
test("gift_emoji_map.json: all ids are strings, one per collection; only ids present in the set are used", async () => {
  assert.ok(Object.keys(GIFT_MAP).length >= 100);
  assert.ok(Object.values(GIFT_MAP).every((v) => typeof v === "string" && /^\d{15,}$/.test(v)));
  const env = makeEnv(); mockNetwork({ emoji: true });
  const m = await emojiMap(env);
  assert.deepEqual(Object.keys(m.gifts).sort(), ["Snoop Cigar", "Snoop Dogg"]);   // the mock set holds just these two
});
