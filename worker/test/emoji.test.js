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
  assert.equal(m.gifts["Snoop Dogg"], "7001");
  assert.equal(m.star, "9001");
  assert.equal(m.gifts["Low Rider"], undefined);                          // not present in the set -> no id
  await emojiMap(env);
  resetEmojiCache(); await emojiMap(env);                                   // second isolate: read from kv
  assert.equal(net.tgCalls.filter((c) => c.method === "getStickerSet").length, 2);
  const t = cardText(ev, { rates, emoji: m });
  assert.match(t, /<tg-emoji emoji-id="7001">🎁<\/tg-emoji> <b>Snoop Dogg<\/b> #5/);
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
