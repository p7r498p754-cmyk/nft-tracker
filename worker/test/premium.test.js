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
  assert.equal(net.tgCalls.filter((c) => c.method === "createInvoiceLink").length, 0);
  await handleUpdate(env, preCheckout(555), NOW);
  assert.equal(net.tgCalls.find((c) => c.method === "answerPreCheckoutQuery").payload.ok, false);
});

test("buying: invoice in Stars, pre-checkout approved, payment activates PREMIUM for 30 days", async () => {
  const { env, net } = await ready(555);
  await kvSet(env, "pay", "1");
  await handleUpdate(env, callback("p:buy", 555), NOW);
  const inv = net.tgCalls.find((c) => c.method === "createInvoiceLink").payload;
  assert.equal(inv.subscription_period, 2592000); assert.equal(inv.currency, "XTR"); assert.equal(inv.prices[0].amount, 150); assert.equal(inv.provider_token, "");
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
  assert.equal((await onSuccessfulPayment(env, 555, sp(555, "x1", { total_amount: 7 }), NOW)).ok, false);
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
  assert.ok(c2(555) <= 5, "FREE capped at 5, got " + c2(555));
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
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=1y"))[1].limited, true);   // FREE: clamped to 30 days
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=7d"))[1].limited, false);
  assert.equal((await call(env, OWNER, "/api/series?k=toybear&p=1y"))[1].limited, false);   // owner: PREMIUM
  const [st, inv] = await call(env, 555, "/api/invoice");
  assert.equal(st, 200); assert.ok(net.tgCalls.find((c) => c.method === "createInvoiceLink").payload.currency === "XTR");
  await handleUpdate(env, payMsg(555, "chM"), NOW);
  [, me] = await call(env, 555, "/api/me");
  assert.equal(me.premium, true);
  assert.equal((await call(env, 555, "/api/series?k=toybear&p=1y"))[1].limited, false);
});

test("closed test: only the owner and listed testers can buy, at 1 Star; the public cannot", async () => {
  const { env, net } = await ready(555);
  await handleUpdate(env, message("/start", 556), NOW);
  await handleUpdate(env, message("/admin pay test", OWNER), NOW);
  await handleUpdate(env, message("/admin tester 556", OWNER), NOW);
  await handleUpdate(env, callback("p:buy", 555), NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "createInvoiceLink").length, 0);            // not a tester
  await handleUpdate(env, callback("p:buy", 556), NOW);
  const inv = net.tgCalls.find((c) => c.method === "createInvoiceLink");
  assert.equal(inv.payload.prices[0].amount, 1);
  await handleUpdate(env, { update_id: 5, pre_checkout_query: { id: "a", from: { id: 556 }, currency: "XTR", total_amount: 1, invoice_payload: "premium:556:30" } }, NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "answerPreCheckoutQuery").at(-1).payload.ok, true);
  await handleUpdate(env, { update_id: 6, pre_checkout_query: { id: "b", from: { id: 555 }, currency: "XTR", total_amount: 1, invoice_payload: "premium:555:30" } }, NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "answerPreCheckoutQuery").at(-1).payload.ok, false);
  await handleUpdate(env, payMsg(556, "chT", { total_amount: 1 }), NOW);
  assert.equal((await planOf(forUser(env, 556, (await getUser(env, 556)).data), NOW)).premium, true);
});

test("the owner can test as a normal FREE person and then get lifetime PREMIUM back", async () => {
  const { env } = await ready(555);
  const owner = async () => planOf(forUser(env, OWNER, (await getUser(env, OWNER))?.data ?? "{}"), NOW);
  assert.equal((await owner()).lifetime, true);
  await handleUpdate(env, message("/admin asfree on", OWNER), NOW);
  assert.equal((await owner()).premium, false);
  await handleUpdate(env, message("/admin asfree off", OWNER), NOW);
  assert.equal((await owner()).lifetime, true);
});

test("price alerts and filters: locked on FREE (limits on), open on PREMIUM", async () => {
  const { env, net } = await ready(555);
  await kvSet(env, "limits", "1");
  await handleUpdate(env, message("/watch Toy Bear", 555), NOW);
  await handleUpdate(env, message("/watch Pet Snake", 555), NOW);
  await handleUpdate(env, message("/watch Plush Pepe", 555), NOW);
  assert.match(sent(net, 555).at(-1).payload.text, /🔒/);
  await handleUpdate(env, callback("pa:menu", 555), NOW);
  const { addAlert } = await import("../src/pricealerts.js");
  const e = forUser(env, 555, (await getUser(env, 555)).data);
  assert.match((await addAlert(e, "Toy Bear ниже 5")).text, /PREMIUM/);
  await handleUpdate(env, payMsg(555, "chA"), NOW);
  const e2 = forUser(env, 555, (await getUser(env, 555)).data);
  assert.doesNotMatch((await addAlert(e2, "Toy Bear ниже 5")).text, /PREMIUM:/);
});

test("an exchange that answered 429 is not asked again during its pause", async () => {
  const { exchangeCoins, resetCooldowns } = await import("../src/marketdata.js");
  resetCooldowns();
  let calls = 0; const orig = globalThis.fetch;
  globalThis.fetch = async () => { calls++; return new Response("slow down", { status: 429 }); };
  try {
    await assert.rejects(exchangeCoins[0]());
    await assert.rejects(exchangeCoins[0]());
    assert.equal(calls, 1);                                         // the second call never left the Worker
  } finally { globalThis.fetch = orig; resetCooldowns(); }
});

test("the 200-person limit keeps newcomers in the waiting line", async () => {
  const env = makeEnv({ CATALOG: CAT }); const net = mockNetwork({});
  await kvSet(env, "user_cap_v2", "3");
  for (const id of [11, 12, 13]) await handleUpdate(env, message("/start", id), NOW);
  assert.equal((await getUser(env, 13)).status, "waiting");
  assert.match(sent(net, 13).at(-1).payload.text, /очеред/);
});

test("payment data survives a backup and restore into a clean database: purchases, expiry date, refund status", async () => {
  const { dumpPage, restore, fingerprint, BACKUP_TABLES } = await import("../src/backup.js");
  const { env } = await ready(555);
  await handleUpdate(env, payMsg(555, "chB1"), NOW);
  await handleUpdate(env, payMsg(555, "chB2"), NOW + DAY);
  await handleUpdate(env, message("/admin refund chB2", OWNER), NOW + DAY);
  const dump = {};
  for (const t of BACKUP_TABLES) { dump[t] = []; let after = 0; for (;;) { const p = await dumpPage(env, t, String(after)); dump[t].push(...p.rows); if (p.next === null) break; after = p.next; } }
  const fresh = makeEnv({ CATALOG: CAT });
  await restore(fresh.DB, dump);
  assert.equal(await fingerprint((await fresh.DB.prepare("SELECT rowid AS _rowid, * FROM payments").all()).results), await fingerprint(dump.payments));
  assert.equal(dump.payments.length, 2);
  const u = await getUser(fresh, 555);
  assert.equal((await planOf(forUser(fresh, 555, u.data), NOW)).until, NOW + 30 * DAY);
  assert.deepEqual((await fresh.DB.prepare("SELECT charge_id, status FROM payments ORDER BY charge_id").all()).results.map((r) => r.status), ["paid", "refunded"]);
});

test("refund of a renewal takes back only its 30 days; a refund after expiry leaves FREE; expiry is exact", async () => {
  const { env } = await ready(555);
  const until = async (t = NOW) => (await planOf(forUser(env, 555, (await getUser(env, 555)).data), t));
  await handleUpdate(env, payMsg(555, "ee11"), NOW);
  await handleUpdate(env, payMsg(555, "ee22"), NOW + 10 * DAY);
  assert.equal((await until()).until, NOW + 60 * DAY);
  await handleUpdate(env, message("/admin refund ee22", OWNER), NOW + 11 * DAY);
  assert.equal((await until()).until, NOW + 30 * DAY);                             // the first purchase stays
  assert.equal((await until(NOW + 30 * DAY - 1)).premium, true);
  assert.equal((await until(NOW + 30 * DAY)).premium, false);                      // exact end
  await handleUpdate(env, message("/admin refund ee11", OWNER), NOW + 40 * DAY);     // refund after it ended
  assert.equal((await until(NOW + 40 * DAY)).premium, false);
  await handleUpdate(env, payMsg(555, "ee33"), NOW + 50 * DAY);                      // buying again later starts from "now"
  assert.equal((await until(NOW + 50 * DAY)).until, NOW + 80 * DAY);
});

test("isolation: one person's tariff, purchases and refunds never touch another's; strangers cannot use owner tools", async () => {
  const { env, net } = await ready(555);
  await handleUpdate(env, message("/start", 556), NOW);
  await handleUpdate(env, payMsg(555, "iso1"), NOW);
  const plan = async (u) => planOf(forUser(env, u, (await getUser(env, u)).data), NOW);
  assert.equal((await plan(555)).premium, true);
  assert.equal((await plan(556)).premium, false);
  await handleUpdate(env, message("/purchases", 556), NOW);
  assert.match(sent(net, 556).at(-1).payload.text, /Покупок пока нет/);
  await handleUpdate(env, message("/admin refund iso1", 556), NOW);                        // not the owner
  await handleUpdate(env, message("/admin pay on", 556), NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "refundStarPayment").length, 0);
  assert.equal(await kvGet(env, "pay", "0"), "0");
  await handleUpdate(env, { update_id: 9, pre_checkout_query: { id: "z", from: { id: 556 }, currency: "XTR", total_amount: 150, invoice_payload: "premium:555:30" } }, NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "answerPreCheckoutQuery").at(-1).payload.ok, false);   // someone else's invoice payload
  await handleUpdate(env, payMsg(556, "iso2", { invoice_payload: "premium:555:30" }), NOW);                 // paid with another person's payload: not activated for anyone new
  assert.equal((await plan(556)).premium, false);
});

test("/admin payments lists purchases with their ids for refunds", async () => {
  const { env, net } = await ready(555);
  await handleUpdate(env, payMsg(555, "list-1234"), NOW);
  await handleUpdate(env, message("/admin payments", OWNER), NOW);
  assert.match(sent(net, OWNER).at(-1).payload.text, /list-1234/);
});

test("after restoring a backup with payments and active subscriptions, renewal, refund and expiry keep working", async () => {
  const { dumpPage, restore, toSql, BACKUP_TABLES } = await import("../src/backup.js");
  const { DatabaseSync } = await import("node:sqlite");
  const { SCHEMA } = await import("../src/schema.js");
  const { BASE_SQL } = await import("../src/salesparts.js");
  const { env } = await ready(555);
  await handleUpdate(env, message("/start", 556), NOW);
  await handleUpdate(env, payMsg(555, "rest-001"), NOW);
  await handleUpdate(env, payMsg(556, "rest-002"), NOW + DAY);
  const dump = {};
  for (const t of BACKUP_TABLES) { dump[t] = []; let after = 0; for (;;) { const p = await dumpPage(env, t, String(after)); dump[t].push(...p.rows); if (p.next === null) break; after = p.next; } }
  // restore through the plain-SQL form into a brand-new database, then run the bot on it
  const fresh = makeEnv({ emptyDB: true, CATALOG: CAT });
  for (const s of SCHEMA) fresh.DB.raw.exec(s);
  for (const s of BASE_SQL) fresh.DB.raw.exec(s);
  fresh.DB.raw.exec(BACKUP_TABLES.map((t) => toSql(t, dump[t])).join("\n"));
  const net = mockNetwork({});
  const plan = async (u, t = NOW) => planOf(forUser(fresh, u, (await getUser(fresh, u)).data), t);
  assert.equal((await plan(555)).until, NOW + 30 * DAY);                       // active subscriptions survived
  assert.equal((await plan(556, NOW + DAY)).until, NOW + DAY + 30 * DAY);
  await handleUpdate(fresh, payMsg(555, "rest-003"), NOW + 2 * DAY);           // renewal on the restored base: added to the remaining time
  assert.equal((await plan(555)).until, NOW + 60 * DAY);
  await handleUpdate(fresh, payMsg(555, "rest-001"), NOW + 2 * DAY);           // an old payment delivered again after the restore: still ignored
  assert.equal((await plan(555)).until, NOW + 60 * DAY);
  await handleUpdate(fresh, message("/admin refund rest-002", OWNER), NOW + 3 * DAY);
  assert.ok(net.tgCalls.find((c) => c.method === "refundStarPayment"));       // a pre-backup payment can still be refunded
  assert.equal((await plan(556, NOW + 3 * DAY)).premium, false);
  assert.equal((await plan(555, NOW + 61 * DAY)).premium, false);              // and expiry still falls back to FREE
});

test("refund accepts the beginning of the charge id or the user id", async () => {
  const { env, net } = await ready(55501);
  await handleUpdate(env, payMsg(55501, "chLongId_ab-12"), NOW);
  await handleUpdate(env, message("/admin refund chLongI", OWNER), NOW);
  assert.equal(net.tgCalls.filter((c) => c.method === "refundStarPayment").length, 1);
  await handleUpdate(env, { ...payMsg(55501, "chSecond99"), update_id: 77 }, NOW);
  await handleUpdate(env, message("/admin refund 55501", OWNER), NOW);
  assert.equal((await env.DB.prepare("SELECT status FROM payments WHERE charge_id='chSecond99'").first()).status, "refunded");
});

test("renewal: a recurring charge extends PREMIUM again and a refund cancels the subscription", async () => {
  const { env, net } = await ready(55502);
  await kvSet(env, "pay", "1");
  await handleUpdate(env, { update_id: 11, message: { chat: { id: 55502, type: "private" }, from: { id: 55502 }, successful_payment: sp(55502, "rcharge1", { is_recurring: true, is_first_recurring: true }) } }, NOW);
  await handleUpdate(env, { update_id: 12, message: { chat: { id: 55502, type: "private" }, from: { id: 55502 }, successful_payment: sp(55502, "rcharge2", { is_recurring: true }) } }, NOW + 30 * DAY);
  assert.equal((await planOf(forUser(env, 55502, (await getUser(env, 55502)).data), NOW + 30 * DAY)).until, NOW + 60 * DAY);
  await handleUpdate(env, message("/admin refund rcharge2", OWNER), NOW + 30 * DAY);
  assert.ok(net.tgCalls.find((c) => c.method === "editUserStarSubscription" && c.payload.is_canceled === true));
});

test("the plan screen shows what is left of the FREE limits", async () => {
  const { env, net } = await ready(55503);
  await kvSet(env, "limits", "1");
  const e = forUser(env, 55503, (await getUser(env, 55503)).data);
  await kvSet(e, "day_cnt", JSON.stringify({ d: Math.floor((NOW + 6 * 3600e3) / DAY), n: 3 }));
  await handleUpdate(env, message("/premium", 55503), NOW);
  const t = sent(net, 55503).at(-1).payload.text;
  assert.match(t, /уведомления сегодня: <b>3<\/b> из 5, осталось <b>2<\/b>/);
  assert.match(t, /коллекции: <b>0<\/b> из 2/);
});

test("FREE over the daily limit: preview without price, market and link; PREMIUM button instead", async () => {
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({ listings: Array.from({ length: 6 }, (_, i) => action({ id: "t" + i, name: "Toy Bear", price: String(10 + i) })) });
  await handleUpdate(env, message("/watch Toy Bear", 55504), NOW);
  await kvSet(env, "limits", "1");
  const e = forUser(env, 55504, (await getUser(env, 55504)).data);
  await kvSet(e, "day_cnt", JSON.stringify({ d: Math.floor((NOW + 6 * 3600e3) / DAY), n: 5 }));
  await scan(env, NOW, await fastPortals(env)); await drain(env, 100, NOW);
  const msgs = sent(net, 55504).map((m) => m.payload);
  const teasers = msgs.filter((m) => /^🔒 <b>Подарок/.test(m.text));
  assert.ok(teasers.length >= 1 && teasers.length <= 3, "teasers: " + teasers.length);
  for (const t of teasers) {
    assert.match(t.text, /Модель/); assert.match(t.text, /Фон/); assert.match(t.text, /Узор/);
    assert.doesNotMatch(t.text, /GRAM|TON|Portals|Fragment|t\.me/);
    assert.ok(/t\.me\/nft\//.test(JSON.stringify(t.link_preview_options ?? {})), "animated gift preview is attached");
    assert.equal(JSON.stringify(t.reply_markup).includes("startapp"), false);
    assert.match(JSON.stringify(t.reply_markup), /p:menu/);
  }
  assert.equal(msgs.filter((m) => /Подарок найден<\/b>\n/.test(m.text) && !/^🔒/.test(m.text)).length, 0);
});

test("refund notifications are idempotent, including out-of-order delivery", async () => {
  const {env}=await ready(555);
  const returned=id=>handleUpdate(env,{message:{chat:{id:555,type:"private"},refunded_payment:sp(555,id)}},NOW);
  const until=async()=>Number(JSON.parse((await getUser(env,555)).data).plan_until);
  await handleUpdate(env,payMsg(555,"one"),NOW);
  await handleUpdate(env,payMsg(555,"two"),NOW);
  await returned("one");
  await returned("one");
  await returned("early");
  await handleUpdate(env,payMsg(555,"early"),NOW);
  assert.equal(await until(),NOW+30*DAY);
});

test("test payment activation rechecks tester eligibility", async () => {
  const {env}=await ready(555);
  await kvSet(env,"pay","test");
  const result=await onSuccessfulPayment(env,555,sp(555,"outside",{total_amount:1}),NOW);
  assert.equal(result.ok,false);
});

test("public sales enforce FREE history even after account removal", async () => {
  const {env}=await ready(555);
  await kvSet(env,"pay","1");
  await kvSet(env,"limits","0");
  for (const uid of [555,999999]) {
    assert.equal((await call(env,uid,"/api/series?k=toybear&p=all"))[1].limited,true);
  }
});

test("malformed Stars receipts cannot grant PREMIUM through coercion", async () => {
  const { env } = await ready(555);
  for (const extra of [{total_amount:"150"}, {total_amount:[150]},
    {telegram_payment_charge_id:{}}, {telegram_payment_charge_id:"   "}]) {
    assert.equal((await onSuccessfulPayment(env,555,sp(555,"invalid",extra),NOW)).ok,false);
  }
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM payments").first()).n,0);
});

test("HTTP webhook: isolated checkout, replay, refund and late receipt after handler reload", async () => {
  const worker = (await import("../src/index.js")).default;
  const env = makeEnv({ CATALOG: CAT });
  const net = mockNetwork({});
  const uid = 555;
  const post = async (id, update, secret = env.WEBHOOK_SECRET, handler = worker) =>
    (await handler.fetch(new Request("https://isolated.invalid/hook", {
      method:"POST", headers:{"x-telegram-bot-api-secret-token":secret},
      body:JSON.stringify({...update, update_id:id})
    }), env)).status;
  const plan = async () => planOf(forUser(env, uid, (await getUser(env,uid)).data), Date.now());
  assert.equal(await post(100,message("/start",uid)),200);
  await kvSet(env,"pay","1");
  assert.equal(await post(101,callback("p:buy",uid)),200);
  const invoice = net.tgCalls.find(c=>c.method==="createInvoiceLink").payload;
  const fields = {invoice_payload:invoice.payload,currency:invoice.currency,total_amount:invoice.prices[0].amount};
  assert.equal(fields.total_amount,150);
  assert.equal(await post(102,preCheckout(uid,fields)),200);
  assert.equal(net.tgCalls.find(c=>c.method==="answerPreCheckoutQuery").payload.ok,true);
  const paid = payMsg(uid,"isolated-charge",fields);
  assert.equal(await post(103,paid,"wrong"),403);
  assert.equal((await plan()).premium,false);
  assert.equal(await post(103,paid),200);
  const active = await plan();
  assert.equal(active.premium,true);
  const fresh = (await import("../src/index.js?reload")).default;
  for (const id of [103,104]) assert.equal(await post(id,paid,undefined,fresh),200);
  assert.equal((await plan()).until,active.until);
  const refund = {message:{chat:{id:uid,type:"private"},refunded_payment:paid.message.successful_payment}};
  for (const id of [105,106]) assert.equal(await post(id,refund),200);
  assert.equal(await post(107,paid),200);
  assert.equal((await plan()).premium,false);
  assert.deepEqual((await env.DB.prepare("SELECT status FROM payments").all()).results.map(r=>r.status),["refunded"]);
});
