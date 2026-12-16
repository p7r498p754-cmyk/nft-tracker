import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, fragItem, fragPage, NOW, OWNER, action, message } from "./helpers.js";
import { parseList, parseAttributes } from "../src/fragment.js";
import { scanFragment } from "../src/scan.js";
import { handleUpdate } from "../src/bot.js";
import * as watch from "../src/watch.js";

const listHtml = (...items) => `<html><body><div class="tm-grid">${items.join("\n")}</div></body></html>`;

test("parseList reads real markup, skips sold items, parses prices", () => {
  const events = parseList(listHtml(
    fragItem("luckylocket", 3005, "Lucky Locket", "48"), fragItem("plushpepe", 727, "Plush Pepe", "1,250.5"),
    fragItem("moodpack", 9, "Mood Pack", "5", { avail: false })), NOW);
  assert.equal(events.length, 2);
  assert.deepEqual([events[0].id, events[0].name, events[0].number, events[0].price, events[0].market],
    ["luckylocket-3005", "Lucky Locket", "3005", 48, "fragment"]);
  assert.equal(events[0].link, "https://fragment.com/gift/luckylocket-3005");
  assert.equal(events[1].price, 1250.5);
  assert.match(events[0].photo, /nft\.fragment\.com\/gift\/luckylocket-3005/);
});

test("parseAttributes reads model, backdrop and symbol", () => {
  assert.deepEqual(parseAttributes(fragPage("Skeleton", "Purple", "Ace Of Hearts")),
    { model: "Skeleton", backdrop: "Purple", symbol: "Ace Of Hearts", rarity: { model: 3, backdrop: 3, symbol: 3 } });
  assert.deepEqual(parseAttributes("<html></html>"), {});
});

const run = (env, now) => scanFragment(env, now);
const sent = (net) => net.sent().filter((c) => c.payload.chat_id === OWNER);

test("first pass is a silent baseline; later new lots are announced once with a direct link", async () => {
  const env = makeEnv();
  await watch.add(env, "Lucky Locket | до 100");
  await watch.onCallback(env, "wf:m:fragment");     // draft only; use the text filter market below
  const items = await watch.filters(env);
  items[0].market = "fragment";
  const { kvSetJson } = await import("../src/db.js");
  await kvSetJson(env, "watch_filters", items);

  let net = mockNetwork({ fragmentList: listHtml(fragItem("luckylocket", 1, "Lucky Locket", "48")) });
  assert.equal((await run(env, NOW)).sent, 0);                       // baseline: nothing announced
  assert.equal(sent(net).length, 0);

  net = mockNetwork({ fragmentList: listHtml(fragItem("luckylocket", 2, "Lucky Locket", "30"), fragItem("luckylocket", 1, "Lucky Locket", "48")) });
  assert.equal((await run(env, NOW + 120e3)).sent, 1);
  const card = sent(net)[0].payload;
  assert.match(card.text, /Подарок найден/);
  assert.match(card.text, /<b>30 TON<\/b>/);
  assert.match(card.text, /🏪 Fragment/);
  assert.equal(card.reply_markup.inline_keyboard[0][0].url, "https://fragment.com/gift/luckylocket-2");
  assert.equal(card.reply_markup.inline_keyboard[0][0].text, "Открыть на Fragment ↗");
  assert.equal((await run(env, NOW + 240e3)).sent, 0);                // never twice
});

test("attribute filters fetch the lot page; non-matching lots are dropped", async () => {
  const env = makeEnv();
  const { kvSetJson } = await import("../src/db.js");
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Lucky Locket", backdrop: "Purple", market: "fragment" }]);
  mockNetwork({ fragmentList: listHtml(fragItem("luckylocket", 1, "Lucky Locket", "48")) });
  await run(env, NOW);                                                  // baseline
  const net = mockNetwork({
    fragmentList: listHtml(fragItem("luckylocket", 2, "Lucky Locket", "30"), fragItem("luckylocket", 3, "Lucky Locket", "31")),
    fragmentPages: { "luckylocket-2": fragPage("Skeleton", "Purple", "Moon"), "luckylocket-3": fragPage("Skeleton", "Black", "Moon") } });
  assert.equal((await run(env, NOW + 120e3)).sent, 1);
  assert.match(sent(net)[0].payload.text, /Фон: <b>Purple<\/b>/);
  assert.equal(net.fragmentCalls.filter((u) => u.includes("/gift/")).length, 2);
});

test("market 'any' matches Fragment; Portals-only filters never fetch Fragment", async () => {
  const env = makeEnv();
  const { kvSetJson } = await import("../src/db.js");
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Lucky Locket" }]);          // default market: portals
  const net = mockNetwork({ fragmentList: listHtml(fragItem("luckylocket", 1, "Lucky Locket", "48")) });
  assert.deepEqual(await run(env, NOW), { skipped: "no fragment filters" });
  assert.equal(net.fragmentCalls.length, 0);
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Lucky Locket", market: "any" }]);
  await run(env, NOW);
  assert.equal(net.fragmentCalls.length, 1);
});

test("Fragment failures are recorded and shown in /status, not thrown", async () => {
  const env = makeEnv();
  const { kvSetJson } = await import("../src/db.js");
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Lucky Locket", market: "fragment" }]);
  let net = mockNetwork({ fragmentStatus: 403 });
  assert.match((await run(env, NOW)).error, /HTTP 403/);
  await handleUpdate(env, message("/status"), NOW);
  assert.match(net.sent().at(-1).payload.text, /HTTP 403 \(1 подряд\)/);
  net = mockNetwork({ fragmentList: "<html>changed</html>" });
  assert.match((await run(env, NOW + 1)).error, /не найдено ни одного лота/);
});

test("discount filter works for Fragment lots against Portals sales", async () => {
  const env = makeEnv();
  const { kvSetJson } = await import("../src/db.js");
  const rows = [1, 2, 3].map((i) => ({ id: "s" + i, name: "Lucky Locket", model: "Skeleton", backdrop: "Purple", symbol: "Moon", price: 100, at: NOW - i * 3600e3 }));
  for (const r of rows) await env.DB.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?)").bind(`${r.id}|${r.at}`, r.id, r.name, r.model, r.backdrop, r.symbol, r.price, r.at).run();
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Lucky Locket", discount: 30, market: "fragment" }]);
  mockNetwork({ fragmentList: listHtml(fragItem("luckylocket", 1, "Lucky Locket", "90")) });
  await run(env, NOW);
  const net = mockNetwork({
    fragmentList: listHtml(fragItem("luckylocket", 2, "Lucky Locket", "60"), fragItem("luckylocket", 3, "Lucky Locket", "95")),
    fragmentPages: { "luckylocket-2": fragPage("Skeleton", "Purple", "Moon"), "luckylocket-3": fragPage("Skeleton", "Purple", "Moon") } });
  assert.equal((await run(env, NOW + 120e3)).sent, 1);
  assert.match(sent(net)[0].payload.text, /<b>60 TON<\/b>/);
});

test("an unexpected Fragment page is described in the error (title, size, start of text)", async () => {
  const env = makeEnv();
  const { kvSetJson } = await import("../src/db.js");
  await kvSetJson(env, "watch_filters", [{ id: "a1", name: "Lucky Locket", market: "fragment" }]);
  mockNetwork({ fragmentList: "<html><head><title>Just a moment...</title></head><body>Checking your browser <script>x()</script></body></html>" });
  const rep = await run(env, NOW);
  assert.match(rep.error, /заголовок: «Just a moment\.\.\.»/);
  assert.match(rep.error, /Checking your browser/);
  assert.doesNotMatch(rep.error, /x\(\)/);
});

// Exact markup copied from the live page (whitespace collapsed to single spaces, as logged by the explore run).
const REAL_ITEMS = `<a href="/gift/luckylocket-3005?collection=all&sort=listed&filter=sale" class="tm-grid-item"> <div class="tm-grid-item-thumb"> <img src="https://nft.fragment.com/gift/luckylocket-3005.medium.jpg" class="tm-grid-thumb"/> <div class="tm-grid-item-num thin-only"> #3005 </div> <div class="tm-grid-item-desc thin-only"></div> </div> <div class="tm-grid-item-content"> <div class="tm-grid-item-name wide-only"> <span class="item-name">Lucky Locket</span> <span class="item-num">&nbsp;#3005</span> </div> <div class="tm-grid-item-desc wide-only"> </div> <div class="tm-grid-item-values"> <div class="tm-grid-item-value tm-value icon-before icon-ton">48</div> <div class="tm-grid-item-status tm-status-avail">For sale</div> </div> </div> </a>
<a href="/gift/moodpack-48447?collection=all&sort=listed&filter=sale" class="tm-grid-item"> <div class="tm-grid-item-thumb"> <div class="tm-grid-item-num thin-only"> #48447 </div> </div> <div class="tm-grid-item-content"> <div class="tm-grid-item-name wide-only"> <span class="item-name">Mood Pack</span> <span class="item-num">&nbsp;#48447</span> </div> <div class="tm-grid-item-values"> <div class="tm-grid-item-value tm-value icon-before icon-ton">1 250.5</div> <div class="tm-grid-item-status tm-status-avail">For sale</div> </div> </div> </a>`;

test("parseList handles the live page whitespace (regression: price parsed as empty)", () => {
  const events = parseList(`<div class="tm-grid">\n  ${REAL_ITEMS.replace(/<\/a>\n/, "</a>\n\n   ")}\n</div>`, NOW);
  assert.equal(events.length, 2);
  assert.deepEqual([events[0].id, events[0].name, events[0].price], ["luckylocket-3005", "Lucky Locket", 48]);
  assert.deepEqual([events[1].id, events[1].price], ["moodpack-48447", 1250.5]);
});

test("parseList: newlines and indentation between tags do not break the price", () => {
  const spaced = REAL_ITEMS.replaceAll("> <", ">\n      <");
  assert.equal(parseList(spaced, NOW).map((e) => e.price).join(), "48,1250.5");
});

test("Fragment requires an exact gift link on the listing anchor", () => {
  const item = fragItem("plushpepe", 727, "Plush Pepe", "48");
  for (const invalid of ['href="/gift/plushpepe-727other"', 'href="/gift/plushpepe-727/archive"',
    'data-href="/gift/plushpepe-727"', 'href="/gift/plushpepe-0"']) {
    assert.deepEqual(parseList(item.replace(/href="[^"]+"/, invalid), NOW), []);
  }
});
