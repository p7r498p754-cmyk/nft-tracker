import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv, mockNetwork, action, fastPortals, message, callback, NOW, OWNER } from "./helpers.js";
import { handleUpdate } from "../src/bot.js";
import { scan } from "../src/scan.js";
import { drain } from "../src/outbox.js";
import { forUser, kvSet, kvSetJson, kvGet, getUser } from "../src/db.js";
import { planOf, allowance, usableFilters, PLANS } from "../src/plans.js";
import { onSuccessfulPayment } from "../src/pay.js";

const CAT = { collections: ["Plush Pepe", "Pet Snake", "Toy Bear", "Heart Locket"], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} };
const DAY = 86400e3;
const sp = (uid, charge, extra = {}) => ({ currency: "XTR", total_amount: 150, invoice_payload: `premium:${uid}:30`, telegram_payment_charge_id: charge, ...extra });
const payMsg = (uid, charge, extra) => ({ update_id: 1, message: { chat: { id: uid, type: "private" }, from: { id: uid }, successful_payment: sp(uid, charge, extra) } });
const preCheckout = (uid, extra = {}) => ({ update_id: 2, pre_checkout_query: { id: "q1", from: { id: uid }, currency: "XTR", total_amount: 150, invoice_payload: `premium:${uid}:30`, ...extra } });
const ready = async (uid) => { const env = makeEnv({ CATALOG: CAT }); const net = mockNetwork({}); await handleUpdate(env, message("/start", uid), NOW); return { env, net }; };
const sent = (net, chat) => net.tgCalls.filter((c) => c.method === "sendMessage" && c.payload.chat_id === chat);

test("a new person is on FREE; the owner has PREMIUM for life", async () => {
  const { env } = await ready(555);
  const free = await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW);
  assert.equal(free.premium, false);
  assert.equal((await planOf(forUser(env, OWNER), NOW)).lifetime, true);
  assert.equal((await planOf(env, NOW)).premium, false);                    // a context without a person is never the owner
});

test("with sales off: no invoice, pre-checkout is declined, nothing changes", async () => {
  const { env, net } = await ready(555);
  await handleUpdate(env, callback("p:buy", 555), NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "sendInvoice").length, 0);
  await handleUpdate(env, preCheckout(555), NOW);
  assert.equal(net.tgCalls.find((c) => c.method === "answerPreCheckoutQuery").payload.ok, false);
});

test("buying: invoice in Stars, pre-checkout approved, payment activates PREMIUM for 30 days", async () => {
  const { env, net } = await ready(555);
  await kvSet(env, "pay", "1");
  await handleUpdate(env, callback("p:buy", 555), NOW);
  const inv = net.tgCalls.find((c) => c.method === "sendInvoice").payload;
  assert.equal(inv.currency, "XTR"); assert.equal(inv.prices[0].amount, 150); assert.equal(inv.provider_token, "");
  await handleUpdate(env, preCheckout(555), NOW);
  assert.equal(net.tgCalls.find((c) => c.method === "answerPreCheckoutQuery").payload.ok, true);
  await handleUpdate(env, payMsg(555, "ch1"), NOW);
  const p = await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW);
  assert.equal(p.premium, true);
  assert.equal(p.until, NOW + 30 * DAY);
  assert.match(sent(net, 555).at(-1).payload.text, /PREMIUM/);
  assert.equal((await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW + 31 * DAY)).premium, false);   // expiry falls back to FREE by itself
});

test("the same payment delivered twice is counted once; renewal adds to the remaining time", async () => {
  const { env } = await ready(555);
  await kvSet(env, "pay", "1");
  await handleUpdate(env, payMsg(555, "ch1"), NOW);
  await handleUpdate(env, payMsg(555, "ch1"), NOW + 1000);
  let p = await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW);
  assert.equal(p.until, NOW + 30 * DAY);
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM payments").first()).n, 1);
  await handleUpdate(env, payMsg(555, "ch2"), NOW + 10 * DAY);
  p = await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW);
  assert.equal(p.until, NOW + 60 * DAY);
});

test("a payment with a wrong amount or payload is rejected", async () => {
  const { env } = await ready(555);
  assert.equal((await onSuccessfulPayment(env, 555, sp(555, "x1", { total_amount: 1 }), NOW)).ok, false);
  assert.equal((await onSuccessfulPayment(env, 555, sp(555, "x2", { invoice_payload: "premium:1:30" }), NOW)).ok, false);
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM payments").first()).n, 0);
});

test("owner tools: grant, revoke, refund, subs; others cannot use them", async () => {
  const { env, net } = await ready(555);
  await handleUpdate(env, message("/admin grant 555 5", 555), NOW);                 // not the owner: ignored
  assert.equal((await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW)).premium, false);
  await handleUpdate(env, message("/admin grant 555 5", OWNER), NOW);
  assert.equal((await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW)).until, NOW + 5 * DAY);
  await handleUpdate(env, message("/admin revoke 555", OWNER), NOW);
  assert.equal((await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW)).premium, false);
  await handleUpdate(env, payMsg(555, "chRef"), NOW);
  await handleUpdate(env, message("/admin refund chRef", OWNER), NOW);
  assert.ok(net.tgCalls.find((c) => c.method === "refundStarPayment"));
  assert.equal((await planOf(forUser(env, 555, (await getUser(env, 555)).data), NOW)).premium, false);
  assert.equal((await env.DB.prepare("SELECT status FROM payments WHERE charge_id='chRef'").first()).status, "refunded");
  await handleUpdate(env, message("/admin refund chRef", OWNER), NOW);                // twice: no second refund
  assert.equal(net.tgCalls.filter((c) => c.method === "refundStarPayment").length, 1);
  await handleUpdate(env, message("/admin subs", OWNER), NOW);
  assert.match(sent(net, OWNER).at(-1).payload.text, /PREMIUM сейчас/);
  await handleUpdate(env, message("/purchases", 555), NOW);
  assert.match(sent(net, 555).at(-1).payload.text, /возврат/);
});

test("filter limits: FREE keeps 2 collections and basic filters only", () => {
  const items = [{ name: "A" }, { name: "B", paused: false }, { name: "C" }, { name: "A", maxPrice: 5 }, { name: "B", model: "m" }, { }];
  const got = usableFilters(items, PLANS.free).map((f) => f.name ?? "*");
  assert.deepEqual(got, ["A", "B", "A"]);
  assert.equal(usableFilters(items, PLANS.premium).length, items.length);
});

test("limits off (default): FREE people keep everything; on: daily limit and interval apply, PREMIUM is exempt", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ listings: Array.from({ length: 14 }, (_, i) => action({ id: "g" + i, name: "Toy Bear", price: String(10 + i) })) });
  await handleUpdate(env, message("/watch Toy Bear", 555), NOW);
  await handleUpdate(env, message("/watch Toy Bear", 556), NOW);
  await handleUpdate(env, payMsg(556, "chP"), NOW);
  assert.equal((await allowance(forUser(env, 555, (await getUser(env, 555)).data), NOW)).enforced, false);
  await scan(env, NOW, await fastPortals(env)); await drain(env, 100, NOW);
  const count = (c) => sent(net, c).filter((m) => /Подарок найден/.test(m.payload.text)).length;
  const before = count(555);
  assert.ok(before > 10, "limits off: all cards delivered, got " + before);
  await kvSet(env, "limits", "1");
  const env2 = makeEnv({ CATALOG: CAT }); const net2 = mockNetwork({ listings: Array.from({ length: 14 }, (_, i) => action({ id: "h" + i, name: "Toy Bear", price: String(10 + i) })) });
  await handleUpdate(env2, message("/watch Toy Bear", 555), NOW); await handleUpdate(env2, message("/watch Toy Bear", 556), NOW);
  await handleUpdate(env2, payMsg(556, "chP"), NOW); await kvSet(env2, "limits", "1");
  await scan(env2, NOW, await fastPortals(env2)); await drain(env2, 100, NOW);
  const c2 = (c) => net2.tgCalls.filter((m) => m.method === "sendMessage" && m.payload.chat_id === c && /Подарок найден/.test(m.payload.text)).length;
  assert.ok(c2(555) <= 10, "FREE capped at 10, got " + c2(555));
  assert.ok(c2(556) > 10, "PREMIUM not capped, got " + c2(556));
});


import { createHmac } from "node:crypto";
import { miniApp } from "../src/miniapp.js";
const initFor = (env, uid) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(NOW / 1000)), query_id: "q", user: JSON.stringify({ id: uid }) });
  const text = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(env.TELEGRAM_BOT_TOKEN).digest()).update(text).digest("hex"));
  return p.toString();
};
const call = async (env, uid, path) => { const r = await miniApp(new Request("https://w.example" + path, { headers: { "x-init-data": initFor(env, uid) } }), env, NOW); return [r.status, await r.json()]; };

test("Mini App: tariff in /api/me, invoice link only when sales are on, history beyond 30 days locked only with limits on", async () => {
  const { env, net } = await ready(555);
  let [, me] = await call(env, 555, "/api/me");
  assert.deepEqual([me.premium, me.pay], [false, false]);
  assert.equal((await call(env, 555, "/api/invoice"))[0], 403);
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=1y"))[0], 200);            // limits off: open
  await kvSet(env, "pay", "1"); await kvSet(env, "limits", "1");
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=1y"))[0], 403);
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=7d"))[0], 200);
  assert.equal((await call(env, OWNER, "/api/series?k=toybear&p=1y"))[0], 200);          // owner: PREMIUM
  const [st, inv] = await call(env, 555, "/api/invoice");
  assert.equal(st, 200); assert.ok(net.tgCalls.find((c) => c.method === "createInvoiceLink").payload.currency === "XTR");
  await handleUpdate(env, payMsg(555, "chM"), NOW);
  [, me] = await call(env, 555, "/api/me");
  assert.equal(me.premium, true);
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=1y"))[0], 200);
});
