// Telegram Stars payments: invoice, pre-checkout, activation, purchase history, refunds, owner tools. Sales are OFF until kv "pay" = "1".
import { kvGet, kvSet, getUser, kvJson } from "./db.js";
import { tg, send, esc, TgError } from "./telegram.js";
import { allowance, usableFilters } from "./plans.js";
import { payMode, PRICE_STARS, PERIOD_DAYS, PLANS, PAID_AMOUNTS, payOn, canBuy, priceFor, limitsOn, planOf, fmtDate, extendSql } from "./plans.js";

const DAY = 86400e3;
const human = (min) => (min >= 120 ? `${Math.round(min / 60)} ч` : `${min} мин`);
const payloadFor = (uid) => `premium:${uid}:${PERIOD_DAYS}`;

export const BUY_BUTTON = { text: `💎 Купить PREMIUM · ${PRICE_STARS} ⭐`, callback_data: "p:buy" };


const norm = (x) => String(x ?? "").trim().toLowerCase();
// "How much is left" block: collections used, notifications today, time to the next delivery, history. Without limits it says so.
export async function usageLines(env, now = Date.now()) {
  const a = await allowance(env, now);
  const p = await planOf(env, now);
  if (p.premium) return ["📊 <b>Ваши лимиты</b>", "• без ограничений: все коллекции, уведомления без лимита, вся история", ""];
  const items = await kvJson(env, "watch_filters", []);
  const named = new Set((Array.isArray(items) ? items : []).filter((f) => f?.name && !f.paused).map((f) => norm(f.name)));
  const L = PLANS.free;
  if (!a.enforced) return ["📊 <b>Ваши лимиты</b>", `• сейчас ограничений нет. После их включения: ${L.collections} коллекции, ${L.dailyCards} уведомлений в сутки`, `• коллекций в фильтрах: ${named.size}`, ""];
  const dayKey = Math.floor((now + 6 * 3600e3) / DAY);
  const cnt = await kvJson(env, "day_cnt", {});
  const used = cnt.d === dayKey ? Number(cnt.n) || 0 : 0;
  const left = Math.max(0, L.dailyCards - used);
  const wait = Math.max(0, Math.ceil((Number(await kvGet(env, "last_card", "0")) + L.intervalMin * 60e3 - now) / 60e3));
  const reset = Math.ceil(((dayKey + 1) * DAY - 6 * 3600e3 - now) / 3600e3);
  return ["📊 <b>Ваши лимиты (FREE)</b>",
    `• коллекции: <b>${Math.min(named.size, L.collections)}</b> из ${L.collections}${named.size > L.collections ? ` (лишних: ${named.size - L.collections}, они не работают)` : ""}`,
    `• уведомления сегодня: <b>${used}</b> из ${L.dailyCards}, осталось <b>${left}</b> (сброс через ~${reset} ч)`,
    `• обновление уведомлений раз в ${L.intervalMin / 60} ч${wait ? `, следующее через ~${human(wait)}` : ", можно прямо сейчас"}`,
    `• история и аналитика: ${L.historyDays} дней`, ""];
}

export async function premiumScreen(env, now = Date.now(), notice = "") {
  const p = await planOf(env, now);
  const on = await canBuy(env, env.uid);
  const lines = [...(notice ? [notice, ""] : []), "💎 <b>PREMIUM</b>", "",
    p.lifetime ? "Ваш тариф: <b>PREMIUM навсегда</b> (владелец)" : p.premium ? `Ваш тариф: <b>PREMIUM</b> до <b>${fmtDate(p.until)}</b>` : "Ваш тариф: <b>FREE</b>", "",
    ...(await usageLines(env, now)),
    "<b>🆓 FREE</b>",
    `• мониторинг Portals и Fragment, до ${PLANS.free.collections} коллекций`,
    `• до ${PLANS.free.dailyCards} уведомлений в сутки, обновление раз в ${PLANS.free.intervalMin / 60} ч`,
    "• базовые фильтры (коллекция, цена)",
    `• мини-приложение: базовая аналитика, история за ${PLANS.free.historyDays} дней`, "",
    `<b>💎 PREMIUM — ${PRICE_STARS} ⭐ на ${PERIOD_DAYS} дней</b>`,
    "• все коллекции без ограничений",
    "• уведомления без суточного лимита и мгновенно, вне очереди",
    "• расширенные фильтры: модель, фон, узор, скидка к рынку",
    "• алерты на изменение цены",
    "• полная история продаж и расширенная аналитика",
    "• лучшие предложения и портфель «Мои NFT»",
    "• значок PREMIUM", "",
    "⚖️ <b>Новое · Оценка трейдов</b>",
    "Сравните подарок, который отдаёте, с тем, который получаете. Бот покажет ориентир по ценам и разницу в GRAM, когда есть данные по обеим сторонам.",
    "• добавьте подарки по ссылке или выберите коллекцию, модель, фон и узор",
    "• сравните графики за 30 дней и цены на выбранную дату",
    "• посмотрите минимальные цены коллекций, редкость атрибутов и примеры продаж, если они доступны"];
  if (!on && !p.premium) lines.push("", "<i>Оплата откроется позже. Пока всё работает бесплатно для всех.</i>");
  const kb = [];
  if (env.APP_URL) kb.push([{ text: "✨ Открыть тариф", web_app: { url: env.APP_URL + "/app?tab=tariff" } }]);
  if (on) kb.push([BUY_BUTTON]);
  kb.push([{ text: "🧾 История покупок", callback_data: "p:history" }], [{ text: "🏠 Меню", callback_data: "m:home" }]);
  return [lines.join("\n"), kb];
}

// A Telegram Stars subscription: only createInvoiceLink supports it (sendInvoice does not). Telegram charges the same amount again every 30 days
// until the user cancels (Telegram → Stars → Subscriptions); every charge arrives as a successful_payment with is_recurring.
export const SUBSCRIPTION_SECONDS = 2592000;
export async function subscriptionLink(env, uid) {
  return tg(env, "createInvoiceLink", {
    title: "NFT Tracker PREMIUM", description: `Все возможности бота. Подписка ${PERIOD_DAYS} дней с автопродлением, отменить можно в любой момент в Telegram.`,
    payload: payloadFor(uid), provider_token: "", currency: "XTR", subscription_period: SUBSCRIPTION_SECONDS,
    prices: [{ label: `PREMIUM, ${PERIOD_DAYS} дней`, amount: await priceFor(env) }],
  });
}

export async function sendInvoice(env, chat, now = Date.now()) {
  if (!(await canBuy(env, chat))) return false;
  const link = await subscriptionLink(env, chat);
  await send(env, chat, `💎 <b>PREMIUM · ${await priceFor(env)} ⭐ за ${PERIOD_DAYS} дней</b>\nПодписка продлевается автоматически каждые ${PERIOD_DAYS} дней. Отменить можно в любой момент: Telegram → Настройки → Мои звёзды → Подписки.`,
    [[{ text: `Оформить подписку · ${await priceFor(env)} ⭐`, url: link }], [{ text: "⬅️ Назад", callback_data: "p:menu" }]]);
  return true;
}

// Must be answered within 10 seconds, so it does no database work except the flag.
export async function onPreCheckout(env, q) {
  const ok = (await canBuy(env, q?.from?.id)) && q?.currency === "XTR" && Number(q.total_amount) === (await priceFor(env)) && q.invoice_payload === payloadFor(q.from?.id);
  await tg(env, "answerPreCheckoutQuery", ok ? { pre_checkout_query_id: String(q.id), ok: true }
    : { pre_checkout_query_id: String(q.id), ok: false, error_message: "Оплата сейчас недоступна. Попробуйте позже." });
  return ok;
}

// Idempotent: the same telegram_payment_charge_id is recorded once, and PREMIUM is extended only when the row was really inserted
// (changes() is 0 for an ignored duplicate), in ONE transaction, so a crash cannot leave a payment without activation or the other way round.
export async function onSuccessfulPayment(env, uid, sp, now = Date.now()) {
  const charge = String(sp?.telegram_payment_charge_id ?? "");
  const amounts = (await payMode(env)) === "test" && await canBuy(env, uid) ? PAID_AMOUNTS : [PRICE_STARS];   // 1 Star is accepted only during the closed test
  if (!charge || sp?.currency !== "XTR" || !amounts.includes(Number(sp.total_amount)) || sp.invoice_payload !== payloadFor(uid)) {
    console.log("payment rejected:", JSON.stringify({ uid, charge, amount: sp?.total_amount, payload: sp?.invoice_payload }));
    if (charge) await send(env, env.OWNER_CHAT_ID, `⚠️ Платёж не распознан (не активирован): пользователь ${uid}, ${sp?.total_amount} ${sp?.currency}, ID <code>${esc(charge)}</code>. Вернуть: <code>/admin refund ${esc(charge)}</code>`).catch(() => {});
    return { ok: false };
  }
  const res = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?, 'active', ?, '{}')").bind(uid, now),
    env.DB.prepare("INSERT OR IGNORE INTO payments(charge_id, uid, stars, days, at, status) VALUES (?,?,?,?,?, 'paid')").bind(charge, uid, Number(sp.total_amount), PERIOD_DAYS, now),
    extendSql(env, uid, PERIOD_DAYS, now, true),                 // runs only if the payment row above was really inserted
  ]);
  const fresh = Number(res?.[1]?.meta?.changes ?? 0) > 0;
  return { ok: true, charge, duplicate: !fresh };
}

export async function history(env, uid, limit = 10) {
  return (await env.DB.prepare("SELECT charge_id, stars, days, at, status FROM payments WHERE uid=? ORDER BY at DESC LIMIT ?").bind(Number(uid), limit).all()).results;
}

export async function historyScreen(env, uid) {
  const rows = await history(env, uid);
  const lines = ["🧾 <b>История покупок</b>", "", ...(rows.length ? rows.map((r) => `• ${fmtDate(r.at)} · PREMIUM ${r.days} дн. · ${r.stars} ⭐ · ${r.status === "refunded" ? "↩️ возврат" : "оплачено"}`) : ["Покупок пока нет."])];
  return [lines.join("\n"), [[{ text: "⬅️ Назад", callback_data: "p:menu" }]]];
}

// Keep a receipt even if Telegram delivers the refund before the payment.
export async function recordRefund(env, uid, charge, stars, now) {
  await env.DB.batch([
    env.DB.prepare("UPDATE payments SET status='refunded', refunded_at=? WHERE charge_id=? AND uid=? AND stars=? AND status='paid'")
      .bind(now, charge, uid, stars),
    env.DB.prepare(`UPDATE users SET data=json_set(data, '$."plan_until"',
      max(?, COALESCE(CAST(json_extract(data, '$."plan_until"') AS INTEGER),0) -
      (SELECT days FROM payments WHERE charge_id=?) * ?))
      WHERE uid=? AND changes()>0`).bind(now, charge, DAY, uid),
    env.DB.prepare("INSERT OR IGNORE INTO payments(charge_id,uid,stars,days,at,status,refunded_at) VALUES(?,?,?,?,?,'refunded',?)")
      .bind(charge, uid, stars, PERIOD_DAYS, now, now),
  ]);
}

export async function onRefundedPayment(env, uid, receipt, now) {
  const charge = receipt.telegram_payment_charge_id;
  if (!Number.isSafeInteger(uid) || uid <= 0 || typeof charge !== "string" || !charge ||
      receipt.currency !== "XTR" || !PAID_AMOUNTS.includes(receipt.total_amount) ||
      receipt.invoice_payload !== payloadFor(uid)) return;
  await recordRefund(env, uid, charge, receipt.total_amount, now);
}

// Owner tools. `refund` returns the Stars through Telegram and takes the bought days back (never below "now").
export async function refund(env, charge, now = Date.now()) {
  // exact id, or the beginning of it (case-sensitive), or a user id (then that user's latest paid payment)
  const cols = "SELECT charge_id, uid, days, stars, status FROM payments";
  let rows = (await env.DB.prepare(`${cols} WHERE substr(charge_id,1,length(?1))=?1 ORDER BY (status='paid') DESC LIMIT 2`).bind(charge).all()).results;
  if (!rows.length && /^\d+$/.test(charge)) rows = (await env.DB.prepare(`${cols} WHERE uid=? ORDER BY (status='paid') DESC, rowid DESC LIMIT 1`).bind(Number(charge)).all()).results;
  if (rows.length > 1 && rows[0].charge_id !== charge) return "Под это начало подходит несколько платежей, укажите больше символов.";
  const p = rows[0];
  if (!p) return "Платёж не найден.";
  charge = p.charge_id;
  if (p.status === "refunded") return "Этот платёж уже возвращён.";
  await tg(env, "editUserStarSubscription", { user_id: p.uid, telegram_payment_charge_id: charge, is_canceled: true }).catch(() => {});   // stop future renewals
  try { await tg(env, "refundStarPayment", { user_id: p.uid, telegram_payment_charge_id: charge }); }
  catch (e) { return "Telegram не вернул Stars: " + String(e?.message ?? e).slice(0, 150); }
  await recordRefund(env, p.uid, charge, p.stars, now);
  return `Возвращено: ${p.stars} ⭐ пользователю ${p.uid}, PREMIUM сокращён на ${p.days} дн.`;
}

export async function grant(env, uid, days, now = Date.now()) {
  if (!(await getUser(env, uid))) return "Такого пользователя нет в боте.";
  await env.DB.batch([extendSql(env, uid, days, now)]);
  const p = await planOf(Object.assign(Object.create(env), { uid: Number(uid) }), now);
  return `PREMIUM у ${uid} до ${fmtDate(p.until)}.`;
}

export async function revoke(env, uid) {
  await env.DB.prepare(`UPDATE users SET data = json_set(data, '$."plan_until"', 0) WHERE uid=?`).bind(Number(uid)).run();
  return `PREMIUM у ${uid} снят (FREE).`;
}

export async function subsSummary(env, now = Date.now()) {
  const a = await env.DB.prepare("SELECT count(*) AS n FROM users WHERE CAST(json_extract(data, '$.\"plan_until\"') AS INTEGER) > ?").bind(now).first();
  const pay = await env.DB.prepare("SELECT count(*) AS n, COALESCE(sum(stars),0) AS s FROM payments WHERE status='paid'").first();
  const rf = await env.DB.prepare("SELECT count(*) AS n FROM payments WHERE status='refunded'").first();
  return [`💎 PREMIUM сейчас: <b>${a.n}</b>`, `Оплат: <b>${pay.n}</b> на ${pay.s} ⭐, возвратов: ${rf.n}`,
    `Продажи: <b>${{ "1": "открыты всем", test: "закрытый тест" }[await payMode(env)] ?? "выключены"}</b> · Лимиты FREE: <b>${(await limitsOn(env)) ? "включены" : "выключены"}</b>`,
    "", "<code>/admin pay on|test|off</code> · <code>/admin tester UID</code> · <code>/admin asfree on|off</code> · <code>/admin limits on|off</code>", "<code>/admin grant UID дни</code> · <code>/admin revoke UID</code> · <code>/admin refund ID_ПЛАТЕЖА</code> · <code>/admin payments</code>"].join("\n");
}

// Owner's list of the latest purchases with their ids (needed for /admin refund).
export async function paymentsList(env, limit = 10) {
  const rows = (await env.DB.prepare("SELECT charge_id, uid, stars, at, status FROM payments ORDER BY at DESC LIMIT ?").bind(limit).all()).results;
  if (!rows.length) return "Платежей пока нет.";
  return ["🧾 <b>Последние платежи</b>", "", ...rows.map((r) => `${fmtDate(r.at)} · ${r.uid} · ${r.stars} ⭐ · ${r.status === "refunded" ? "↩️ возврат" : "оплачено"}\n<code>${esc(r.charge_id)}</code>`),
    "", "Вернуть: <code>/admin refund ID</code>"].join("\n");
}
