import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, NOW, OWNER } from "./helpers.js";
import { scan } from "../src/scan.js";
import * as watch from "../src/watch.js";
import { kvSetJson } from "../src/db.js";
import worker from "../src/index.js";

// Cloudflare D1's free plan has a daily row-read budget; these tests pin down how the scan uses the database.
const CAT = { collections: ["Astral Shard", "Plush Pepe", "Toy Bear"], allBackdrops: ["Dusty Rose", "Amber"], backdropsBy: {},
  symbols: { "Plush Pepe": ["Coconut"], "Toy Bear": ["Coconut"] }, models: { "Plush Pepe": ["Pepe with Heart"], "Toy Bear": ["Pepe with Heart"] } };

test("a busy scan touches the database a few times, not once per lot", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const lots = Array.from({ length: 100 }, (_, i) => action({ id: "t" + i, name: "Toy Bear", minutesAgo: 1 }));
  mockNetwork({ listings: lots });
  await kvSetJson(env, "watch_filters", [{ id: "a", name: "Plush Pepe", discount: 30 }]);
  env.DB.log.length = 0; env.DB.meter.calls = 0;
  await scan(env, NOW, await fastPortals(env));
  const q = env.DB.log;
  assert.equal(q.filter((s) => s.includes("FROM sent WHERE sid")).length, 0, "no lot matched, so no 'already sent' lookups");
  assert.equal(q.filter((s) => /FROM sales WHERE at>/.test(s) && !/GROUP BY/.test(s)).length, 0, "never loads all recent sales");
  assert.equal(q.filter((s) => s.includes("INSERT OR IGNORE INTO catalog")).length, 0, "names the catalog knows are not rewritten");
  assert.ok(env.DB.meter.calls < 40, `too many database calls: ${env.DB.meter.calls}`);   // free plan: 50 per invocation, a batch counts once
});

test("a discount filter loads sales of that one collection only, once per scan", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const lots = Array.from({ length: 5 }, (_, i) => action({ id: "p" + i, price: "60", minutesAgo: 1 }));
  mockNetwork({ listings: lots });
  await kvSetJson(env, "watch_filters", [{ id: "a", name: "Plush Pepe", discount: 30 }]);
  env.DB.log.length = 0;
  await scan(env, NOW, await fastPortals(env));
  const salesQueries = env.DB.log.filter((s) => s.includes("FROM sales WHERE name=?"));
  assert.equal(salesQueries.length, 1);
  assert.equal(env.DB.log.filter((s) => s.includes("FROM sent_v2 WHERE sid IN")).length, 1);   // "already sent" for everybody in one read
});

test("unknown names are learned once per instance, then not rewritten", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const ev = [{ name: "Brand New Gift", backdrop: "Fresh", symbol: "New", model: "M" }];
  await watch.learn(env, ev);
  const first = env.DB.log.filter((s) => s.includes("INSERT OR IGNORE INTO catalog")).length;
  await watch.learn(env, ev);
  assert.equal(env.DB.log.filter((s) => s.includes("INSERT OR IGNORE INTO catalog")).length, first);
  assert.deepEqual(await watch.options(env, "nft"), ["Astral Shard", "Brand New Gift", "Plush Pepe", "Toy Bear"]);
});

test("when the database is over its daily limit, the person still gets an explanation", async () => {
  const env = makeEnv();
  const net = mockNetwork({});
  const limit = new Error("D1_ERROR: Your account has exceeded D1's free tier daily row read limit.");
  env.DB = { prepare: () => { throw limit; }, batch: async () => { throw limit; } };
  const req = (body) => new Request("https://w.example/", { method: "POST", body: JSON.stringify(body),
    headers: { "x-telegram-bot-api-secret-token": "s3cret" } });
  const res = await worker.fetch(req(message("/start")), env);
  assert.equal(res.status, 200);
  assert.match(net.sent().at(-1).payload.text, /дневной лимит/);
  assert.equal(net.sent().at(-1).payload.chat_id, OWNER);
  await worker.fetch(req(message("/start", 999)), env);
  assert.match(net.sent().at(-1).payload.text, /дневной лимит/);
  assert.equal(net.sent().at(-1).payload.chat_id, 999);
});
