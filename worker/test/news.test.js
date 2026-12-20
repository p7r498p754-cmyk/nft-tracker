import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { handleUpdate } from "../src/bot.js";
import { kvGet, kvSet } from "../src/db.js";
import { release } from "../src/release.js";
import { makeEnv, message } from "./helpers.js";

const channel = -1001234567890;
function publish(env, secret = env.WEBHOOK_SECRET) {
  return worker.fetch(new Request("https://example.org/api/news?id=" + encodeURIComponent(release.id), {
    method: "POST", headers: { "x-telegram-bot-api-secret-token": secret },
  }), env);
}

test("only owner can bind a writable channel, with no backfill", async t => {
  const env = makeEnv();
  let writable = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const results = {
      getChat: { id: channel, type: "channel", title: "News" },
      getMe: { id: 1 },
      getChatMember: { status: "administrator", can_post_messages: writable },
      sendMessage: { message_id: 1 },
    };
    if (url.endsWith("/sendMessage")) assert.notEqual(JSON.parse(options.body).chat_id, channel);
    return Response.json({ ok: true, result: results[url.split("/").pop()] });
  });
  const bind = "/admin news @testchannel";
  await handleUpdate(env, message(bind));
  assert.equal(await kvGet(env, "news_channel"), null);
  writable = true;
  await handleUpdate(env, message(bind, 888));
  assert.equal(await kvGet(env, "news_channel"), null);
  await handleUpdate(env, message(bind));
  assert.equal(await kvGet(env, "news_channel"), String(channel));
  assert.equal(await (await publish(env)).text(), "Skipped");
  await handleUpdate(env, message("/admin news off"));
  assert.equal(await (await publish(env)).text(), "Channel disabled");
});

test("authenticated deployment announces a new release once, including concurrent retries", async t => {
  const env = makeEnv();
  await kvSet(env, "news_channel", channel);
  const api = t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true, result: { message_id: 123 } }));
  assert.equal((await publish(env, "wrong")).status, 403);
  await Promise.all([publish(env), publish(env)]);
  assert.equal(await (await publish(env)).text(), "Skipped");
  assert.equal(api.mock.callCount(), 1);
  const payload = JSON.parse(api.mock.calls[0].arguments[1].body);
  assert.equal(payload.chat_id, channel);
  assert.ok(payload.text.includes("NFT Tracker"));
});
