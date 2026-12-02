import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { kvGet } from "../src/db.js";

const last = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload;
const urlButtons = (p) => (p.reply_markup?.inline_keyboard ?? []).flat().filter((b) => b.url).map((b) => b.url);

test("/contact sets, shows and clears the owner's username (accepts @name, links and plain names)", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/contact"), NOW);
  assert.match(last(net).text, /пока не задан/);
  for (const input of ["@nishjta", "https://t.me/nishjta", "t.me/nishjta/", "nishjta"]) {
    await handleUpdate(env, message("/contact " + input), NOW);
    assert.equal(await kvGet(env, "contact"), "nishjta", input);
  }
  assert.match(last(net).text, /Сохранил: @nishjta/);
  assert.deepEqual(urlButtons(last(net)), ["https://t.me/nishjta"]);
  await handleUpdate(env, message("/contact reset"), NOW);
  assert.equal(await kvGet(env, "contact"), "");
});

test("bad usernames are refused and nothing is stored", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  for (const bad of ["@a", "@1abcde", "@abc def", "@ab-cde", "@evil<script>", "javascript:alert(1)"]) {
    await handleUpdate(env, message("/contact " + bad), NOW);
    assert.match(last(net).text, /Не похоже на юзернейм/, bad);
  }
  assert.equal(await kvGet(env, "contact", ""), "");
});

test("the contact appears in help, settings and in the closed-mode reply to strangers", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/contact @nishjta"), NOW);
  await handleUpdate(env, message("/help"), NOW);
  assert.match(last(net).text, /Вопросы, идеи и сообщения об ошибках: @nishjta/);
  assert.ok(urlButtons(last(net)).includes("https://t.me/nishjta"));
  await handleUpdate(env, message("/settings"), NOW);
  assert.match(last(net).text, /Контакт владельца: @nishjta/);
  await handleUpdate(env, message("привет", 999), NOW);
  const p = last(net);
  assert.equal(p.chat_id, 999);
  assert.match(p.text, /закрытом режиме/);
  assert.match(p.text, /Связаться с владельцем: @nishjta/);
  assert.deepEqual(urlButtons(p), ["https://t.me/nishjta"]);
});

test("without a contact the screens stay clean; strangers cannot set it", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/help"), NOW);
  assert.doesNotMatch(last(net).text, /Вопросы, идеи/);
  await handleUpdate(env, message("привет", 999), NOW);
  assert.doesNotMatch(last(net).text, /Связаться с владельцем/);
  await handleUpdate(env, message("/contact @hacker", 999), NOW);
  assert.equal(await kvGet(env, "contact", ""), "");
  await handleUpdate(env, callback("m:help", 999), NOW);                      // strangers' buttons do nothing
  assert.equal(await kvGet(env, "contact", ""), "");
});

// ---- the "Связаться" button under alerts ------------------------------------------------------
import { action, fastPortals } from "./helpers.js";
import { scan } from "../src/scan.js";
import * as watch from "../src/watch.js";

const alertKeyboard = (net) => net.tgCalls.find((c) => c.method === "sendMessage" && c.payload.link_preview_options?.show_above_text).payload.reply_markup.inline_keyboard;

test("alerts and examples carry a 'Связаться' button that opens the owner's chat", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ number: 5 })] });
  await handleUpdate(env, message("/contact @nishjta"), NOW);
  await watch.add(env, "Plush Pepe");
  assert.equal((await scan(env, NOW, await fastPortals(env))).sent, 1);
  const kb = alertKeyboard(net);
  assert.deepEqual(kb.at(-1), [{ text: "📩 Связаться", url: "https://t.me/nishjta" }]);
  assert.equal(kb[0][0].text, "Открыть на Portals ↗");                       // the lot button stays first
  net.tgCalls.length = 0;
  await handleUpdate(env, message("/example Plush Pepe"), NOW);
  assert.deepEqual(alertKeyboard(net).at(-1), [{ text: "📩 Связаться", url: "https://t.me/nishjta" }]);
});

test("no contact set → no button; changing the contact changes the button", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ number: 5 })] });
  await watch.add(env, "Plush Pepe");
  await scan(env, NOW, await fastPortals(env));
  assert.equal(alertKeyboard(net).flat().some((b) => /Связаться/.test(b.text)), false);
  await handleUpdate(env, message("/contact @new_owner"), NOW);
  net.tgCalls.length = 0;
  mockNetwork({ listings: [action({ id: "g2", number: 6, minutesAgo: 1 })] });
  const net2 = mockNetwork({ listings: [action({ id: "g2", number: 6, minutesAgo: 1 })] });
  await scan(env, NOW + 61e3, await fastPortals(env));
  assert.equal(alertKeyboard(net2).at(-1)[0].url, "https://t.me/new_owner");
});
