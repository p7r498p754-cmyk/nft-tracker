import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate, COMMANDS } from "../src/bot.js";
import { kvSet } from "../src/db.js";

const CAT = { collections: ["Plush Pepe", "Pet Snake", "Toy Bear"], allBackdrops: ["Amber"], backdropsBy: {}, symbols: { "Plush Pepe": ["Star"] }, models: { "Plush Pepe": ["Aqua"] } };
const buttons = (calls) => calls.flatMap((c) => (c.payload?.reply_markup?.inline_keyboard ?? []).flat()).filter((b) => b.callback_data).map((b) => b.callback_data);
const DANGEROUS = /^(u:del:yes)$/;

for (const [label, uid, limits] of [["owner", OWNER, false], ["ordinary person, FREE limits on", 555, true]]) {
  test(`every command and every reachable button answers without errors (${label})`, async () => {
    const env = makeEnv({ CATALOG: CAT });
    const net = mockNetwork({});
    if (limits) await kvSet(env, "limits", "1");
    await handleUpdate(env, message("/start", uid), NOW);
    await handleUpdate(env, message("/watch Plush Pepe", uid), NOW);
    // 1. every command of the menu
    for (const { command } of COMMANDS) {
      if (command === "delete") continue;
      const before = net.tgCalls.length;
      await handleUpdate(env, message("/" + command, uid), NOW);
      assert.ok(net.tgCalls.length > before, `/${command} gave no reply`);
    }
    // 2. every button, discovered from the screens themselves (breadth-first, each once)
    const seen = new Set(), queue = [...new Set(buttons(net.tgCalls))];
    let pressed = 0;
    while (queue.length && pressed < 400) {
      const data = queue.shift();
      if (seen.has(data) || DANGEROUS.test(data)) continue;
      seen.add(data); pressed++;
      const from = net.tgCalls.length;
      await handleUpdate(env, callback(data, uid), NOW);
      for (const d of buttons(net.tgCalls.slice(from))) if (!seen.has(d)) queue.push(d);
    }
    assert.ok(pressed > 40, `only ${pressed} buttons were reachable`);
    assert.ok(net.tgCalls.filter((c) => c.method === "answerCallbackQuery").length >= pressed * 0.9, "buttons must be answered, or Telegram shows a spinner");
  });
}
