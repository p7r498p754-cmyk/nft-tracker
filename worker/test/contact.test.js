import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { kvGet } from "../src/db.js";

const last = (net) => net.tgCalls.filter((c) => ["sendMessage", "editMessageText"].includes(c.method)).at(-1).payload;
const urlButtons = (p) => (p.reply_markup?.inline_keyboard ?? []).flat().filter((b) => b.url).map((b) => b.url);

test("/contact: everyone sees the author's contact (default @nishjta); only the owner can change it", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/contact", 999), NOW);
  assert.match(last(net).text, /@nishjta/);
  assert.doesNotMatch(last(net).text, /Изменить/);
  assert.deepEqual(urlButtons(last(net)), ["https://t.me/nishjta"]);
  await handleUpdate(env, message("/contact @hacker", 999), NOW);
  assert.equal(await kvGet(env, "contact", ""), "");
  await handleUpdate(env, message("/contact"), NOW);
  assert.match(last(net).text, /Изменить/);
  for (const input of ["@newname", "https://t.me/newname", "t.me/newname/", "newname"]) {
    await handleUpdate(env, message("/contact " + input), NOW);
    assert.equal(await kvGet(env, "contact"), "newname", input);
  }
  assert.match(last(net).text, /Сохранил: @newname/);
  await handleUpdate(env, message("/contact reset"), NOW);
  assert.equal(await kvGet(env, "contact"), "");
  await handleUpdate(env, message("/contact", 999), NOW);
  assert.match(last(net).text, /@nishjta/);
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

test("the contact appears in help and settings", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  await handleUpdate(env, message("/help"), NOW);
  assert.match(last(net).text, /Вопросы, идеи и сообщения об ошибках: @nishjta/);
  assert.ok(urlButtons(last(net)).includes("https://t.me/nishjta"));
  await handleUpdate(env, message("/settings"), NOW);
  assert.match(last(net).text, /Связаться с автором: @nishjta/);
});

// ---- cards do not carry the owner's contact (lots have no seller contact to offer) -------------
import { action, fastPortals } from "./helpers.js";
import { scan } from "../src/scan.js";
import * as watch from "../src/watch.js";

test("alerts and examples have no 'Связаться' button, even when a contact is set", async () => {
  const env = makeEnv();
  const net = mockNetwork({ listings: [action({ number: 5 })] });
  await handleUpdate(env, message("/contact @nishjta"), NOW);
  await watch.add(env, "Plush Pepe");
  assert.equal((await scan(env, NOW, await fastPortals(env))).sent, 1);
  const kb = () => net.tgCalls.filter((c) => c.method === "sendMessage" && c.payload.link_preview_options?.show_above_text).at(-1).payload.reply_markup.inline_keyboard;
  assert.equal(kb().flat().some((b) => /Связаться|t\.me\/nishjta/.test(b.text + (b.url ?? ""))), false);
  assert.equal(kb()[0][0].text, "Открыть на Portals ↗");
  await handleUpdate(env, message("/example Plush Pepe"), NOW);
  assert.equal(kb().flat().some((b) => /Связаться/.test(b.text)), false);
});
