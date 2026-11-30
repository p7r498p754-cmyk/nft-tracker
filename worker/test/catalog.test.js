import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, summary } from "../scripts/build-catalog.mjs";
import { makeEnv, mockNetwork } from "./helpers.js";
import * as watch from "../src/watch.js";

// Shapes copied from the real Portals answers (/collections/preview, /backdrops/floors, /attribute-floors).
const preview = { collections: [{ name: "Plush Pepe", short_name: "plushpepe" }, { name: "Toy Bear", short_name: "toybear" },
  { name: "Whip Cupcake", short_name: "whipcupcake" }] };
const backdrops = { floorPrices: { "Shamrock Green": "5.47", Amber: "5.5", "Indigo Dye": "5.49" } };
const attrs = {
  models: [{ name: "Demoman", floor_price: "5.47", collection_name: "Whip Cupcake" }],
  attribute_floors: {
    plushpepe: { backdrops: { Amber: "9", Cyberpunk: "9" }, symbols: { Coconut: "9", Moon: "9" }, models: { "Pepe with Heart": "9" } },
    toybear: { backdrops: { Amber: "1" }, patterns: { Star: "1" }, models: {} },
    unknownshort: { backdrops: { Ghost: "1" } },
  },
};

test("buildCatalog: collections, backdrops, symbols, models", () => {
  const c = buildCatalog(preview, attrs, backdrops, new Date("2026-11-30T00:00:00Z"));
  assert.deepEqual(c.collections, ["Plush Pepe", "Toy Bear", "Whip Cupcake"]);
  assert.deepEqual(c.symbols, { "Plush Pepe": ["Coconut", "Moon"], "Toy Bear": ["Star"] });
  assert.deepEqual(c.backdropsBy["Plush Pepe"], ["Amber", "Cyberpunk"]);
  assert.deepEqual(c.models["Whip Cupcake"], ["Demoman"]);
  assert.deepEqual(c.allBackdrops, ["Amber", "Cyberpunk", "Indigo Dye", "Shamrock Green"]);   // no "Ghost": unknown collection
  assert.match(summary(c), /коллекций 3, фонов 4/);
});

test("buildCatalog tolerates empty or odd answers", () => {
  const c = buildCatalog({}, null, undefined);
  assert.deepEqual(c.collections, []);
  assert.deepEqual(c.allBackdrops, []);
});

test("pickers show the full catalog; backdrops and patterns follow the chosen collection", async () => {
  const catalog = buildCatalog(preview, attrs, backdrops);
  const env = makeEnv({ CATALOG: catalog });
  mockNetwork({});
  const labels = (kb) => kb.slice(1, -2).flat().map((b) => b.text);
  let [, kb] = await watch.onCallback(env, "wf:list:nft:0");
  assert.deepEqual(labels(kb), ["Plush Pepe", "Toy Bear", "Whip Cupcake"]);
  [, kb] = await watch.onCallback(env, "wf:list:bd:0");               // no collection yet: every backdrop
  assert.deepEqual(labels(kb), ["Amber", "Cyberpunk", "Indigo Dye", "Shamrock Green"]);
  await watch.onCallback(env, "wf:pick:nft:0");                       // Plush Pepe
  [, kb] = await watch.onCallback(env, "wf:list:bd:0");
  assert.deepEqual(labels(kb), ["Amber", "Cyberpunk"]);
  [, kb] = await watch.onCallback(env, "wf:list:sym:0");
  assert.deepEqual(labels(kb), ["Coconut", "Moon"]);
});

test("115 collections page through 12 per page", async () => {
  const many = Array.from({ length: 125 }, (_, i) => `Gift ${String(i).padStart(3, "0")}`);
  const env = makeEnv({ CATALOG: { collections: many, allBackdrops: [], symbols: {}, backdropsBy: {} } });
  const [text, kb] = await watch.onCallback(env, "wf:list:nft:10");
  assert.match(text, /Всего вариантов: 125/);
  assert.ok(kb.at(-2).some((b) => b.text === "11/11"));
  assert.equal(kb.slice(1, -2).flat().length, 5);
});

test("market data is added on top of the catalog", async () => {
  const env = makeEnv({ CATALOG: { collections: ["Plush Pepe"], allBackdrops: [], symbols: {}, backdropsBy: {} } });
  await watch.learn(env, [{ name: "Brand New Gift", backdrop: "Fresh", symbol: "" }]);
  assert.deepEqual(await watch.options(env, "nft"), ["Brand New Gift", "Plush Pepe"]);
});
