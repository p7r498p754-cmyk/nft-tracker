import test from "node:test";
import assert from "node:assert/strict";
import {fullTestWebhook} from "../src/test_webhook.js";
import {makeEnv, mockNetwork, message} from "./helpers.js";

test("dedicated webhook only handles invited private Test chats", async () => {
  const net = mockNetwork({});
  const env = {FULL_TEST_DB:makeEnv().DB, TEST_DC_SECRET:"fixture",
    TEST_TELEGRAM_BOT_TOKEN:"fixture", FULL_TEST_INVITES:"555"};
  const post = (body, path="/test/telegram", token="fixture") =>
    fullTestWebhook(new Request("https://isolated.invalid"+path, {method:"POST",
      headers:{"x-telegram-bot-api-secret-token":token}, body:JSON.stringify(body)}),env);
  const update = {...message("/start",555),update_id:111};
  assert.equal((await post(update,"/telegram")).status,404);
  assert.equal((await post(update,"/test/telegram","wrong")).status,403);
  assert.equal((await post({...message("/start",777),update_id:112})).status,200);
  assert.equal(net.tgCalls.length,0);
  assert.equal((await post(update)).status,200);
  assert.ok(net.tgCalls.some(call=>call.method==="sendMessage" && call.payload.chat_id===555));
});
