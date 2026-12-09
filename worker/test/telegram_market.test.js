import assert from "node:assert/strict";
import { test } from "node:test";
import { kvSetJson } from "../src/db.js";
import { telegramMarketIngest } from "../src/telegram_market.js";
import { makeEnv, mockNetwork, NOW, OWNER } from "./helpers.js";

for (const market of ["telegram", "any"]) {
test(`Telegram Market handles ${market} filters, baselines and deduplicates alerts`, async () => {
  const env = makeEnv({ TELEGRAM_MARKET_SECRET: "test-secret" });
  await kvSetJson(env, "watch_filters", [{ id:"stars", market, name:"Chill Flame", ...(market === "telegram" ? {max:310} : {}) }]);
  const net = mockNetwork();
  const post = (rows, now, authorization = "Bearer test-secret") => telegramMarketIngest(
    new Request("https://worker.example/api/telegram-market", {
      method:"POST", headers:{ authorization }, body:JSON.stringify(rows),
    }), env, now);
  assert.deepEqual(await (await post({ action:"collections" }, NOW)).json(), {collections:["Chill Flame"]});
  const old = { slug:"ChillFlame-20056", collection:"Chill Flame", stars:353 };
  const target = { slug:"ChillFlame-28429", collection:"Chill Flame", stars:303 };
  assert.equal((await post([old], NOW, "Bearer wrong")).status, 403);
  assert.equal((await (await post([old], NOW)).json()).sent, 0);
  assert.equal((await (await post([old,target], NOW + 90000)).json()).sent, 1);
  assert.equal((await (await post([old,target], NOW + 180000)).json()).sent, 0);
  const messages = net.sent().filter(call => call.payload.chat_id === OWNER);
  assert.equal(messages.length, 1);
  assert.match(messages[0].payload.text, /303 ⭐ Stars/);
  assert.doesNotMatch(messages[0].payload.text, /353|GRAM/);
  assert.equal(messages[0].payload.reply_markup.inline_keyboard[0][0].url, "https://t.me/nft/ChillFlame-28429");
});
}
