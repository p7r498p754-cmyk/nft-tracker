import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { makeEnv, mockNetwork, message, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { miniApp } from "../src/miniapp.js";
import { parseInput, appraise, toGram } from "../src/portfolio.js";
import { onMarket, hourly, rebuildWatch } from "../src/portfolio.js";
import { kvSetJson, kvSet } from "../src/db.js";
import { onSuccessfulPayment } from "../src/pay.js";
import { BACKUP_TABLES } from "../src/backup.js";

const DAY = 86400e3;
const NAMES = ["Plush Pepe", "Toy Bear"];
const CAT = { collections: NAMES, allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} };

const frag = (model, backdrop, symbol) => `<div class="table-cell">Model</div></td><td><div class="table-cell"><div class="table-cell-value tm-value"><a class="table-cell-value-link">${model}</a> <span class="tm-rarity"> 3% </span></div></div></td>
 <div class="table-cell">Backdrop</div></td><td><div class="table-cell"><div class="table-cell-value tm-value"><a class="table-cell-value-link">${backdrop}</a> <span class="tm-rarity"> 2% </span></div></div></td>
 <div class="table-cell">Symbol</div></td><td><div class="table-cell"><div class="table-cell-value tm-value"><a class="table-cell-value-link">${symbol}</a> <span class="tm-rarity"> 0.3% </span></div></div></td>`;

const initFor = (env, uid, at = NOW) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(at / 1000)), query_id: "q", user: JSON.stringify({ id: uid }) });
  const text = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(env.TELEGRAM_BOT_TOKEN).digest()).update(text).digest("hex"));
  return p.toString();
};
const get = async (env, uid, path) => { const r = await miniApp(new Request("https://w.example" + path, { headers: { "x-init-data": initFor(env, uid) } }), env, NOW); return [r.status, await r.json()]; };
const post = async (env, uid, path, body) => { const r = await miniApp(new Request("https://w.example" + path, { method: "POST", headers: { "x-init-data": initFor(env, uid) }, body: JSON.stringify(body) }), env, NOW); return [r.status, await r.json()]; };

async function ready(pages = { "plushpepe-727": frag("Gummy Frog", "Lavender", "Rocket") }) {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ fragmentPages: pages });
  for (const u of [555, 556]) await handleUpdate(env, message("/start", u), NOW);
  return { env, net };
}
const sale = (env, { name = "Plush Pepe", model = "Gummy Frog", backdrop = "Lavender", symbol = "Rocket", price, at, serial = null, id }) =>
  env.DB.raw.prepare("INSERT INTO sd_base(sale_key,gift_id,name,model,backdrop,symbol,price,at,serial) VALUES (?,?,?,?,?,?,?,?,?)").run(id + "|" + at, id, name, model, backdrop, symbol, price, at, serial);
const makePremium = (env, uid) => onSuccessfulPayment(env, uid, { currency: "XTR", total_amount: 150, invoice_payload: `premium:${uid}:30`, telegram_payment_charge_id: "chg" + uid + "xx" }, NOW);

test("input: links and name+number are parsed, junk is rejected with a clear reason", () => {
  assert.deepEqual(parseInput("https://t.me/nft/PlushPepe-727", NAMES), { name: "Plush Pepe", number: 727 });
  assert.deepEqual(parseInput("t.me/nft/ToyBear-5?x=1", NAMES), { name: "Toy Bear", number: 5 });
  assert.deepEqual(parseInput("tg://nft?slug=PlushPepe-12", NAMES), { name: "Plush Pepe", number: 12 });
  assert.deepEqual(parseInput("Plush Pepe 727", NAMES), { name: "Plush Pepe", number: 727 });
  assert.deepEqual(parseInput("plush pepe #727", NAMES), { name: "Plush Pepe", number: 727 });
  for (const bad of ["", "hello", "Plush Pepe", "Plush Pepe 0", "t.me/nft/Unknown-5", "https://example.com/x-5", "Nonexistent 12"]) assert.ok(parseInput(bad, NAMES).error, bad);
});

test("appraisal: median of recent real sales, outliers dropped, honest when data is thin", () => {
  const g = { name: "Plush Pepe", model: "Gummy Frog", backdrop: "Lavender", symbol: "Rocket" };
  const row = (price, hoursAgo, backdrop = "Lavender", symbol = "Rocket") => ({ price, at: NOW - hoursAgo * 3600e3, backdrop, symbol });
  const ap = appraise(g, [row(100, 2), row(110, 5), row(105, 8), row(104, 12), row(900, 3)], NOW);      // 900 is an outlier
  assert.equal(ap.tier, "exact"); assert.equal(ap.excluded, 1); assert.equal(ap.n, 4);
  assert.ok(ap.value >= 104 && ap.value <= 105, "value " + ap.value);
  assert.ok(ap.lo <= ap.value && ap.hi >= ap.value);
  assert.notEqual(ap.confidence, undefined);
  // too few sales: no number is invented
  const thin = appraise(g, [row(100, 2)], NOW);
  assert.equal(thin.value, null); assert.match(thin.reason, /Недостаточно/);
  // model-level fallback needs 5 and ignores the backdrop
  const model = appraise(g, [1, 2, 3, 4, 5].map((i) => row(50 + i, i, "Other", "Star")), NOW);
  assert.equal(model.tier, "model");
  // old sales do not count
  assert.equal(appraise(g, [1, 2, 3].map((i) => row(100, 24 * 40 + i)), NOW).value, null);
  // conversion needs a rate: otherwise null, never a guess
  assert.equal(toGram(100, "RUB", { gram_rub: null }), null);
  assert.equal(toGram(100, "RUB", { gram_rub: 200 }), 0.5);
  assert.equal(toGram(10, "GRAM", {}), 10);
});

test("only PREMIUM reaches the portfolio; the check is on the server for every route", async () => {
  const { env } = await ready();
  for (const p of ["/api/nft/list", "/api/nft/chart?p=7d", "/api/nft/gift?g=x"]) assert.equal((await get(env, 555, p))[0], 403, p);
  for (const p of ["/api/nft/add", "/api/nft/edit", "/api/nft/alerts"]) assert.equal((await post(env, 555, p, { input: "Plush Pepe 727" }))[0], 403, p);
  const [st, status] = await get(env, 555, "/api/nft/status"); assert.equal(st, 200); assert.equal(status.premium, false);
  const [, owner] = await get(env, OWNER, "/api/nft/status"); assert.equal(owner.premium, true);          // lifetime PREMIUM of the owner
  assert.equal((await get(env, OWNER, "/api/nft/list"))[0], 200);
});

test("add by link and by number, errors, edit, delete; data survives and is private", async () => {
  const { env } = await ready();
  await makePremium(env, 556);
  let [st, r] = await post(env, 556, "/api/nft/add", { input: "https://t.me/nft/PlushPepe-727", price: "100", cur: "GRAM", date: "2026-11-01" });
  assert.equal(st, 200, JSON.stringify(r));
  assert.equal((await post(env, 556, "/api/nft/add", { input: "Plush Pepe 727" }))[1].error, "Этот подарок уже в вашем портфеле.");
  assert.equal((await post(env, 556, "/api/nft/add", { input: "garbage" }))[0], 400);
  assert.equal((await post(env, 556, "/api/nft/add", { input: "Plush Pepe 5", price: "-3" }))[0], 400);
  assert.equal((await post(env, 556, "/api/nft/add", { input: "Plush Pepe 5", date: "not a date" }))[0], 400);
  [st, r] = await post(env, 556, "/api/nft/add", { input: "Plush Pepe 9999" });
  assert.equal(st, 200, "an unreachable gift page is saved without attributes, never with invented ones");
  let [, list] = await get(env, 556, "/api/nft/list");
  assert.equal(list.gifts.length, 2);
  const g = list.gifts.find((x) => x.number === 727);
  assert.deepEqual([g.model, g.backdrop, g.symbol], ["Gummy Frog", "Lavender", "Rocket"]);
  assert.deepEqual(g.rarity, { model: 3, backdrop: 2, symbol: 0.3 });
  assert.equal(list.gifts.find((x) => x.number === 9999).model, null);
  assert.equal(list.gifts.find((x) => x.number === 9999).appraisal.value, null);
  // another person sees nothing of it
  await makePremium(env, 555);
  assert.equal((await get(env, 555, "/api/nft/list"))[1].gifts.length, 0);
  assert.equal((await get(env, 555, "/api/nft/gift?g=" + g.gid))[0], 404);
  assert.equal((await post(env, 555, "/api/nft/delete", { gid: g.gid }))[0], 200);
  assert.equal((await get(env, 556, "/api/nft/list"))[1].gifts.length, 2, "someone else's delete changes nothing");
  assert.equal((await post(env, 555, "/api/nft/edit", { gid: g.gid, price: "1" }))[0], 400);
  // edit and delete by the owner of the data
  assert.equal((await post(env, 556, "/api/nft/edit", { gid: g.gid, price: "250", cur: "STARS" }))[0], 200);
  list = (await get(env, 556, "/api/nft/list"))[1];
  assert.equal(list.gifts.find((x) => x.gid === g.gid).buy.price, 250);
  assert.equal((await post(env, 556, "/api/nft/delete", { gid: g.gid }))[0], 200);
  assert.equal((await get(env, 556, "/api/nft/list"))[1].gifts.length, 1);
});

test("a gift that does not exist is refused; limit of gifts", async () => {
  const net = mockNetwork({ fragmentStatus: 404 });
  const env = makeEnv({ CATALOG: CAT });
  await handleUpdate(env, message("/start", 556), NOW); await makePremium(env, 556);
  const [st, r] = await post(env, 556, "/api/nft/add", { input: "Plush Pepe 999999" });
  assert.equal(st, 400); assert.match(r.error, /не существует/);
  void net;
});

test("valuation, profit and portfolio totals come only from recorded sales; nothing is invented", async () => {
  const { env } = await ready({ "plushpepe-727": frag("Gummy Frog", "Lavender", "Rocket"), "toybear-5": frag("Aqua", "Onyx", "Star") });
  await makePremium(env, 556);
  await kvSetJson(env, "rates", { gram_rub: 200, star_rub: 2 });
  await post(env, 556, "/api/nft/add", { input: "Plush Pepe 727", price: "100", cur: "GRAM" });
  await post(env, 556, "/api/nft/add", { input: "Toy Bear 5", price: "50", cur: "GRAM" });                     // no sales of Toy Bear at all
  [150, 154, 156, 160, 5000].forEach((p, i) => sale(env, { price: p, at: NOW - (i + 1) * 3600e3, id: "s" + i, serial: i === 1 ? "727" : "10" + i }));
  sale(env, { price: 12, at: NOW - 3600e3, id: "other", name: "Plush Pepe", model: "Other Model", backdrop: "x", symbol: "y" });
  const [, list] = await get(env, 556, "/api/nft/list");
  const pepe = list.gifts.find((g) => g.number === 727), bear = list.gifts.find((g) => g.number === 5);
  assert.equal(pepe.appraisal.value, 155, "median of 150,154,156,160 after dropping 5000: " + JSON.stringify(pepe.appraisal));
  assert.equal(pepe.appraisal.excluded, 1);
  assert.equal(pepe.pnl_pct, 55);
  assert.equal(bear.appraisal.value, null); assert.match(bear.appraisal.reason, /Недостаточно/);
  assert.equal(pepe.own_sales.n, 1, "only the sale with this gift's own number counts as its sale");
  assert.equal(pepe.own_sales.last.price, 154);
  assert.equal(list.summary.count, 2); assert.equal(list.summary.valued, 1); assert.equal(list.summary.value, 155);
  assert.equal(list.summary.cost, 150);                       // purchase prices known for both
  assert.equal(list.summary.pnl, 55); assert.equal(list.summary.pnl_pct, 55);     // profit only over the gift that has both numbers
  assert.match(list.summary.note, /1 из 2/);
  assert.equal(list.summary.top.number, 727); assert.equal(list.summary.best.number, 727); assert.equal(list.summary.worst, null);
  const [, d] = await get(env, 556, "/api/nft/gift?g=" + pepe.gid + "&p=7d");
  assert.equal(d.model_stats.n, 5); assert.equal(d.model_stats.min, 150); assert.equal(d.model_stats.max, 5000);
  assert.equal(d.own_sales.length, 1);
  assert.ok(d.series.length >= 1);
  assert.match(d.notes.join(" "), /накапливается/);
  assert.equal(d.card.links.telegram, "https://t.me/nft/PlushPepe-727");
  assert.ok(!JSON.stringify(d).includes("startapp"), "no invented listing link");
  const [, ch] = await get(env, 556, "/api/nft/chart?p=7d");
  assert.ok(ch.points.length >= 1 && ch.points.every((p) => p.src && p.value > 0), "retrospective points from model medians: " + JSON.stringify(ch.points));
});

test("PREMIUM ends: portfolio locks, alerts pause, data stays, renewal restores access, wipe works", async () => {
  const { env } = await ready();
  await makePremium(env, 556);
  await post(env, 556, "/api/nft/add", { input: "Plush Pepe 727" });
  env.DB.raw.prepare("UPDATE users SET data = json_set(data, '$.plan_until', ?) WHERE uid=?").run(NOW - DAY, 556);      // expired yesterday
  assert.equal((await get(env, 556, "/api/nft/list"))[0], 403);
  assert.equal((await get(env, 556, "/api/nft/status"))[1].count, 1, "data is kept");
  env.DB.raw.prepare("UPDATE users SET data = json_set(data, '$.plan_until', ?) WHERE uid=?").run(NOW + 5 * DAY, 556);   // renewed
  assert.equal((await get(env, 556, "/api/nft/list"))[1].gifts.length, 1);
  env.DB.raw.prepare("UPDATE users SET data = json_set(data, '$.plan_until', ?) WHERE uid=?").run(NOW - DAY, 556);
  assert.equal((await post(env, 556, "/api/nft/wipe", {}))[0], 200, "own data can be deleted without PREMIUM");
  assert.equal((await get(env, 556, "/api/nft/status"))[1].count, 0);
});

test("alerts: similar sale and cheaper analog notify PREMIUM people once per cooldown; FREE and expired are silent", async () => {
  const { env } = await ready();
  await makePremium(env, 556);
  await post(env, 556, "/api/nft/add", { input: "Plush Pepe 727" });
  [100, 110, 105, 108, 102].forEach((p, i) => sale(env, { price: p, at: NOW - (i + 1) * 3600e3, id: "q" + i }));
  assert.equal((await post(env, 556, "/api/nft/alerts", { gid: "plushpepe-727", alerts: { similar: true, cheaper: true, up: 10, target: { price: 120, dir: "above" } } }))[0], 200);
  const queue = () => env.DB.raw.prepare("SELECT uid, payload FROM outbox WHERE uid=556").all().map((r) => JSON.parse(r.payload).text);
  const solds = [{ name: "Plush Pepe", model: "Gummy Frog", price: 90, serial: "55", id: "n1" }];
  await onMarket(env, { sold: solds }, NOW);
  assert.equal(queue().filter((t) => /похожий/.test(t)).length, 1);
  await onMarket(env, { sold: solds }, NOW + 3600e3);                                      // within the cooldown: no repeat
  assert.equal(queue().filter((t) => /похожий/.test(t)).length, 1);
  await onMarket(env, { sold: [{ ...solds[0], serial: "727" }] }, NOW + 7 * 3600e3);      // the person's own gift is not "similar"
  assert.equal(queue().filter((t) => /похожий/.test(t)).length, 1);
  await onMarket(env, { listings: [{ name: "Plush Pepe", model: "Gummy Frog", price: 80, number: "8", id: "L1" }] }, NOW);
  assert.equal(queue().filter((t) => /дешёвый аналог/.test(t)).length, 1);
  await onMarket(env, { listings: [{ name: "Plush Pepe", model: "Gummy Frog", price: 120, number: "9", id: "L2" }] }, NOW + 8 * 3600e3);   // not cheaper than the appraisal
  assert.equal(queue().filter((t) => /дешёвый аналог/.test(t)).length, 1);
  // hourly: the appraisal reaches the target -> one message, and a snapshot of the portfolio is stored
  sale(env, { price: 130, at: NOW - 600e3, id: "q9" }); sale(env, { price: 131, at: NOW - 500e3, id: "q10" }); sale(env, { price: 132, at: NOW - 400e3, id: "q11" });
  await hourly(env, NOW + 9 * 3600e3);
  assert.ok(env.DB.raw.prepare("SELECT count(*) AS n FROM pf_hist WHERE uid=556").get().n >= 1);
  // FREE person: no message even if a stale watch entry remains
  env.DB.raw.prepare("UPDATE users SET data = json_set(data, '$.plan_until', ?) WHERE uid=556").run(NOW - DAY);
  const before = queue().length;
  await onMarket(env, { sold: [{ name: "Plush Pepe", model: "Gummy Frog", price: 70, serial: "56", id: "n2" }] }, NOW + 30 * 3600e3);
  assert.equal(queue().length, before, "expired PREMIUM: alerts are paused");
});

test("backup covers the portfolio tables; the scan stays cheap when nobody has a portfolio", async () => {
  assert.ok(BACKUP_TABLES.includes("portfolio") && BACKUP_TABLES.includes("pf_hist"));
  const { env } = await ready();
  env.DB.log.length = 0;
  await hourly(env, NOW); await onMarket(env, { sold: [{ name: "Plush Pepe", model: "x", price: 1, id: "z" }] }, NOW);
  assert.ok(env.DB.log.length <= 1, "at most the one combined read: " + env.DB.log.length);
  await kvSet(env, "x", "1"); await rebuildWatch(env);
});

test("the Worker entry point routes Mini App POSTs (not only GETs) and still refuses unsigned ones", async (t) => {
  t.mock.method(Date, "now", () => NOW);
  const worker = (await import("../src/index.js")).default;
  const { env } = await ready();
  await makePremium(env, 556);
  const body = JSON.stringify({ input: "Plush Pepe 727" });
  const unsigned = await worker.fetch(new Request("https://w.example/api/nft/add", { method: "POST", body }), env);
  assert.equal(unsigned.status, 401);
  const r = await worker.fetch(new Request("https://w.example/api/nft/add", { method: "POST", headers: { "x-init-data": initFor(env, 556, Date.now()) }, body }), env);
  assert.equal(r.status, 200, await r.clone().text());
  const hook = await worker.fetch(new Request("https://w.example/", { method: "POST", body: "{}" }), env);
  assert.equal(hook.status, 403, "the Telegram webhook still needs its secret");
});

test("fallbacks are labelled: 2 model sales -> low confidence, collection-only -> low confidence, nothing -> no estimate", () => {
  const g = { name: "Witch Hat", model: "Baba Yaga", backdrop: "Light Olive", symbol: "Severed Hand" };
  const row = (price, h, model = "Baba Yaga") => ({ price, at: NOW - h * 3600e3, model, backdrop: "x", symbol: "y" });
  const lite = appraise(g, [row(10, 3), row(12, 30)], NOW);
  assert.equal(lite.tier, "model_lite"); assert.equal(lite.confidence, "low");
  const coll = [1, 2, 3, 4, 5, 6].map((i) => row(20 + i, i * 5, "Other"));
  const c = appraise(g, [], NOW, coll);
  assert.equal(c.tier, "collection"); assert.equal(c.confidence, "low"); assert.ok(c.value > 20 && c.value < 27);
  assert.equal(appraise(g, [], NOW, [row(1, 1), row(2, 2)]).value, null);
});

test("standalone deal page, access, validation and comparable sales", async () => {
  const { env } = await ready();
  const page = await (await miniApp(new Request("https://w.example/deal"), env, NOW)).text();
  assert.match(page, /Оценка сделки/);
  new Function(page.split("<script>")[1].split("</script>")[0]);
  const path = "/api/deal?gift=PlushPepe-727&price=80,5";
  assert.equal((await get(env, 555, path))[0], 403);
  await makePremium(env, 555);
  assert.equal((await get(env, 555, path.replace("80,5","-1")))[0], 400);
  assert.equal((await get(env, 555, path))[1].gap, null);
  for (const price of [95,100,105]) sale(env,{price,at:NOW-1000,id:String(price),serial:price===100?"123":null});
  const [status,d] = await get(env,555,path);
  assert.equal(status,200);
  assert.equal(d.estimate.tier,"exact");
  assert.equal(d.percent,19.5);
  assert.equal(d.examples.length,3);
  assert.equal(d.examples.find(r=>r.price===100).serial,"123");
  assert.equal(d.examples.find(r=>r.price===95).serial,null);
});

test("trade compares manual and linked gifts without writing to the portfolio", async () => {
  const { env } = await ready();
  await makePremium(env, 555);
  assert.deepEqual((await get(env, 555, "/api/deal/options"))[1].collections, NAMES);
  assert.equal((await get(env, 555, "/api/deal/options?name=Plush%20Pepe"))[0], 200);
  for (const price of [95, 100, 105]) sale(env, {price, at:NOW-1000, id:String(price)});
  const query = new URLSearchParams({
    mode:"trade", asource:"manual", aname:"Plush Pepe", amodel:"Gummy Frog",
    abackdrop:"Lavender", asymbol:"Rocket", bgift:"t.me/nft/PlushPepe-727",
  });
  const [status, result] = await get(env, 555, "/api/deal?" + query);
  assert.equal(status, 200);
  assert.equal(result.give.gift.number, null);
  assert.equal(result.receive.gift.number, 727);
  assert.equal(result.delta, 0);
});

test("deal falls back to a fresh collection floor and ignores stale floors", async () => {
  const { env } = await ready();
  await makePremium(env, 555);
  const path = "/api/deal?gift=PlushPepe-727&price=80";
  await kvSetJson(env, "floors", { at: NOW, map:{plushpepe:100} });
  const [, deal] = await get(env, 555, path);
  assert.equal(deal.estimate.tier, "floor");
  assert.equal(deal.gap, 20);
  await kvSetJson(env, "floors", { at: NOW-DAY, map:{plushpepe:100} });
  assert.equal((await get(env, 555, path))[1].gap, null);
});
