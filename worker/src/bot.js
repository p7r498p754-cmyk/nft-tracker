import { newsSettings } from "./news.js";
// Telegram update handling: screens, commands, buttons and typed input. Open to everyone: each person gets their own filters and settings.
import { kvGet, kvSet, kvJson, kvSetJson, ensureSchema, forUser, getUser, countUsers, setStatus, deleteUser, migrateLegacy } from "./db.js";
import { premiumScreen, sendInvoice, onPreCheckout, onSuccessfulPayment, onRefundedPayment, historyScreen, refund, grant, revoke, subsSummary, paymentsList } from "./pay.js";
import { planOf, fmtDate, limitsOn, canBuy, payOn } from "./plans.js";
import { WELCOME_FREE, WELCOME_PREMIUM_LINE, TERMS, PAYSUPPORT } from "./texts.js";
import { backlog, enqueue } from "./outbox.js";
import * as watch from "./watch.js";
import { contactOf } from "./card.js";
import { dealsScreen } from "./deals.js";
import { addAlert, alertsScreen, onAlertAction, onAlertText } from "./pricealerts.js";
import { buildDigest, digestCfg, digestScreen, onDigestAction } from "./digest.js";
import { cardAction, label as quietLabel, mutedList, mutedScreen, onMutedAction, onQuietAction, quietCommand, quietOf, quietScreen, tzOffset } from "./prefs.js";
import { answerCallback, esc, reply, send } from "./telegram.js";

export const COMMANDS = [
  ["start", "Главное меню"],
  ["app", "Telegram Market, фильтры и аналитика"],
  ["deals", "Лучшие предложения со скидкой"],
  ["watch", "Мои фильтры"],
  ["templates", "Готовые шаблоны фильтров"],
  ["alert", "Алерт на цену: /alert Plush Pepe 6000"],
  ["digest", "Ежедневная сводка"],
  ["quiet", "Тихие часы: /quiet 23-7"],
  ["example", "Пример уведомления: /example Pet Snake"],
  ["status", "Состояние мониторинга"],
  ["settings", "Настройки: анимация, пауза"],
  ["help", "Помощь"],
  ["contact", "Связаться с автором"],
  ["link", "Формат ссылки на лот Portals"],
  ["privacy", "Какие данные хранит бот"],
  ["terms", "Условия покупки PREMIUM"],
  ["paysupport", "Поддержка по платежам"],
  ["delete", "Удалить мои данные"],
].map(([command, description]) => ({ command, description }));

const HOME = [{ text: "🏠 Меню", callback_data: "m:home" }];

// Owner's Telegram username for questions and support; set by the owner with /contact.
const USERNAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const contactButton = (name) => (name ? [{ text: "📩 Связаться с владельцем", url: `https://t.me/${name}` }] : null);
const minutes = (ms) => Math.max(0, Math.floor(ms / 60e3));
const inMin = (ms) => { const m = Math.max(1, Math.ceil(ms / 60e3)); return m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60} мин`; };

async function health(env, now) {
  const meta = await kvJson(env, "cycle", {});
  const fr = await kvJson(env, "fragment", null);
  const tm = await kvJson(env, "telegram", null);
  const items = await watch.filters(env);
  const usesFragment = items.some((f) => !f.paused && ["fragment", "any"].includes(f.market || "portals"));
  const portalsOk = meta.ok_at && now - meta.ok_at < 5 * 60e3 && !meta.error;
  const fragmentOk = fr?.ok_at && now - fr.ok_at < 6 * 60e3 && !fr.error;
  return {
    meta, fr, items, usesFragment, tm,
    telegram: !env.TELEGRAM_MARKET_SECRET ? "отключён" : tm?.error ? "⚠️" : !tm?.ok_at ? "⏳" : now - tm.ok_at < 30 * 60e3 ? "✅" : "⚠️",
    portals: meta.portalsReason ? "⏸" : portalsOk ? "✅" : meta.ok_at ? "⚠️" : "⏳",
    fragment: !usesFragment ? "💤" : fragmentOk ? "✅" : fr ? "⚠️" : "⏳",
  };
}

async function notifyLine(env, now) {
  if ((await kvGet(env, "active", "1")) !== "1") return "🔕 Уведомления: <b>выключены</b>";
  const until = await watch.pausedUntil(env, now);
  return until ? `⏸ Пауза: <b>ещё ${inMin(until - now)}</b>` : "🔔 Уведомления: <b>включены</b>";
}

async function homeScreen(env, now, notice = "") {
  const h = await health(env, now);
  const tariffShown = (await planOf(env, now)).premium || (await limitsOn(env)) || (await canBuy(env, env.uid));
  const active = h.items.filter((f) => !f.paused).length;
  const lines = [
    ...(notice ? [notice, ""] : []),
    `💎 <b>NFT Tracker</b>${(await planOf(env, now)).premium ? " · <b>PREMIUM</b>" : ""}`,
    "Бесплатные уведомления о подарках Telegram под ваши фильтры.",
    "",
    await notifyLine(env, now),
    `🎯 Фильтров: <b>${active}</b>${h.items.length > active ? ` (+${h.items.length - active} на паузе)` : ""}`,
    `🏪 Telegram Market ${h.telegram} · Portals ${h.portals} · Fragment ${h.fragment}`,
    h.meta.ok_at ? `🕒 Последняя проверка: ${minutes(now - h.meta.ok_at)} мин назад · Portals` : "🕒 Первая проверка ещё не прошла",
  ];
  if (!h.items.length) lines.push("", "👉 Начните с «⚡ Шаблонов»: готовые фильтры в одно касание.");
  return [lines.join("\n"), [
    ...(env.APP_URL ? [[{ text: "🔎 Telegram Market · Отслеживание", web_app: { url: env.APP_URL + "/app" } }]] : []),
    [{ text: "🔥 Лучшие предложения", callback_data: "m:deals" }],
    [{ text: "🎯 Мои фильтры", callback_data: "m:filters" }, { text: "⚡ Шаблоны", callback_data: "t:menu" }],
    [{ text: "🔔 Алерты на цену", callback_data: "pa:menu" }, { text: "🧪 Пример", callback_data: "watch:example" }],
    [env.APP_URL ? { text: "📈 Аналитика цен", web_app: { url: `${env.APP_URL}/app?tab=cols` } } : { text: "📈 Аналитика цен", callback_data: "m:app" }],
    ...(env.APP_URL ? [[{ text: "⚖️ Оценка сделки", web_app: { url: env.APP_URL + "/deal" } }]] : []),
    [{ text: "📊 Статус", callback_data: "m:status" }, { text: "⚙️ Настройки", callback_data: "m:settings" }],
    [{ text: "❓ Помощь", callback_data: "m:help" }, ...(tariffShown ? [env.APP_URL ? { text: "💎 Тариф", web_app: { url: env.APP_URL + "/tariff" } } : { text: "💎 Тариф", callback_data: "p:menu" }] : [])],
  ]];
}

async function statusScreen(env, now) {
  const h = await health(env, now);
  const sales = (await kvJson(env, "sales_count", null))?.n ?? "—";    // counted every 6 hours, not on every /status
  const cat = watch.catalogOf(env);
  const floors = await kvJson(env, "floors", null);
  const rates = await kvJson(env, "rates", null);
  const lines = ["📊 <b>Состояние</b>", "", await notifyLine(env, now), ""];
  lines.push(`<b>Telegram Market</b> ${h.telegram}`);
  if (h.tm?.ok_at) lines.push(`Последняя партия · ${minutes(now - h.tm.ok_at)} мин назад · лотов ${h.tm.listings ?? 0}`);
  lines.push(`<b>Portals</b> ${h.portals}`);
  if (h.meta.portalsReason) lines.push(esc(h.meta.portalsReason));
  if (h.meta.ok_at) lines.push(`Проверка ${minutes(now - h.meta.ok_at)} мин назад · объявлений ${h.meta.listings ?? 0} · отправлено ${h.meta.sent ?? 0}`);
  if (h.meta.error) lines.push(`⚠️ ${esc(h.meta.error)} (${h.meta.failures} подряд)`);
  lines.push("", `<b>Fragment</b> ${h.fragment}`);
  if (!h.usesFragment) lines.push("Не используется: нет фильтров с маркетом Fragment или «Все маркеты».");
  else if (h.fr?.error) lines.push(`⚠️ ${esc(h.fr.error)} (${h.fr.failures} подряд)`);
  else if (h.fr?.ok_at) lines.push(`Проверка ${minutes(now - h.fr.ok_at)} мин назад · лотов на странице ${h.fr.listings}`);
  lines.push("", "<b>Данные</b>",
    `Продаж для оценки: ≈${sales}`,
    cat.collections?.length
      ? `Каталог: ${cat.collections.length} коллекций, ${cat.allBackdrops.length} фонов, узоры для ${Object.keys(cat.symbols).length} коллекций (от ${String(cat.at).slice(0, 10)})`
      : "Каталог ещё не загружен: в кнопках только то, что бот увидел на рынке.",
    floors?.at ? `Мин. цены коллекций: обновлены ${minutes(now - floors.at)} мин назад` : "Мин. цены коллекций: ещё не загружены",
    rates?.gram_rub ? `Курс для ⭐: 1 GRAM ≈ ${(rates.gram_rub / rates.star_rub).toFixed(1)} ⭐` : "Курс для ⭐: ещё не загружен");
  return [lines.join("\n"), [[{ text: "🔄 Обновить", callback_data: "m:status" }], HOME]];
}

async function settingsScreen(env, now, notice = "") {
  const active = (await kvGet(env, "active", "1")) === "1";
  const until = await watch.pausedUntil(env, now);
  const lines = [...(notice ? [notice, ""] : []), "⚙️ <b>Настройки</b>", "",
    await notifyLine(env, now),
    `🌙 Тихие часы: <b>${quietLabel(await quietOf(env), await tzOffset(env))}</b>`,
    `📰 Ежедневная сводка: <b>${(await digestCfg(env)).on ? `${String((await digestCfg(env)).hour).padStart(2, "0")}:00` : "выключена"}</b>`,
    `🙈 Скрытые коллекции: <b>${(await mutedList(env)).length}</b>`, "",
    `📩 Связаться с автором: @${esc(await contactOf(env))} — /contact`,
    `🔗 Ссылка на лот Portals: <code>${esc(await watch.linkTemplate(env))}</code> — изменить: /link`];
  const kb = [
    [{ text: "🌙 Тихие часы", callback_data: "q:menu" }, { text: "📰 Сводка", callback_data: "g:menu" }],
    [{ text: "🙈 Скрытые коллекции", callback_data: "x:menu" }, { text: "🔔 Алерты на цену", callback_data: "pa:menu" }],
    [{ text: "⏸ 1 ч", callback_data: "s:pause:60" }, { text: "⏸ 3 ч", callback_data: "s:pause:180" }, { text: "⏸ 8 ч", callback_data: "s:pause:480" }],
  ];
  if (until) kb.push([{ text: "▶️ Снять паузу", callback_data: "s:pause:0" }]);
  kb.push([{ text: active ? "🔕 Выключить уведомления" : "🔔 Включить уведомления", callback_data: "s:notify" }], HOME);
  return [lines.join("\n"), kb];
}

const HELP = [
  "❓ <b>Как пользоваться</b>", "",
  "<b>1. Создайте фильтр.</b> Самое простое — «⚡ Шаблоны» (готовые фильтры в одно касание). Или «➕ Новый фильтр»: коллекция, модель, фон, узор, цена, скидка, маркет → «Сохранить».",
  "🔥 /deals — лучшие предложения со скидкой прямо сейчас, без всяких фильтров.",
  "<b>2. Ждите уведомлений.</b> Telegram Market проверяется по расписанию сборщика. Первая проверка коллекции проходит без уведомлений. Бот проверяет Portals каждую минуту, Fragment — каждые 2 минуты. Подходящий новый лот приходит карточкой «🎯 Подарок найден»: подарок от самого Telegram (с анимацией) прикреплён к сообщению, ниже цена, характеристики и кнопка на сам лот.",
  "<b>3. Управляйте.</b> В «🎯 Мои фильтры» фильтр можно изменить ✏️, приостановить ⏸ или удалить 🗑. Под каждой карточкой есть «⏸ Пауза 1 ч».", "",
  "<b>Что значит в карточке</b>",
  "• ≈⭐ — пересчёт по курсу, примерно.",
  "• Процент у фона, модели и узора — редкость.",
  "• 📊 Мин. цена коллекции — самый дешёвый лот коллекции на Portals.",
  "• 💡 Оценка — медиана недавних продаж такой же модели. Это ориентир, не гарантия прибыли.", "",
  "<b>Под каждой карточкой:</b> «➕ Следить за коллекцией» создаёт фильтр, «🔕 Скрыть» убирает коллекцию из уведомлений (вернуть: ⚙️ Настройки → Скрытые коллекции), «⏸ Пауза 1 ч».",
  "<b>🌙 Тихие часы</b> (/quiet 23-7): ночью уведомления не приходят, утром бот присылает одну сводку.",
  "<b>🔔 Алерт на цену</b> (/alert Plush Pepe 6000): бот напишет, когда самый дешёвый лот коллекции станет ниже (или выше, если добавить «выше») вашей цены.",
  "<b>📰 Ежедневная сводка</b> (/digest): раз в сутки — уведомления, самые активные коллекции, изменения минимальных цен и лучшие предложения. Время — в ⚙️ Настройках.", "",
  "<b>Команды:</b> /start — меню · /deals — лучшие предложения · /watch — фильтры · /templates — шаблоны · /quiet — тихие часы · /example Pet Snake — пример · /status · /settings · /help", "",
  "Бот ничего не покупает и не просит ключи, пароли или деньги.",
  "Иконки подарков — кастомные эмодзи из набора @GiftChanges (данные соответствий: api.changes.tg).",
].join("\n");

const screens = {
  home: homeScreen,
  filters: (env) => watch.listScreen(env),
  status: statusScreen,
  settings: settingsScreen,
  help: async (env) => {
    const name = await contactOf(env);
    return [HELP + (name ? `\n\n📩 Вопросы, идеи и сообщения об ошибках: @${esc(name)}` : ""), [...(contactButton(name) ? [contactButton(name)] : []), HOME]];
  },
};

async function onSetting(env, data, now) {
  const [, what, arg] = data.split(":");
  if (what === "notify") {
    const on = (await kvGet(env, "active", "1")) === "1";
    await kvSet(env, "active", on ? "0" : "1");
    return settingsScreen(env, now, on ? "🔕 Уведомления выключены." : "🔔 Уведомления включены.");
  }
  if (what === "pause") {
    const mins = Number(arg);
    if (![0, 60, 180, 480].includes(mins)) return settingsScreen(env, now);
    await kvSet(env, "pause_until", mins ? now + mins * 60e3 : 0);
    return settingsScreen(env, now, mins ? `⏸ Пауза на ${inMin(mins * 60e3)}. Лоты за это время присылаться не будут.` : "▶️ Пауза снята.");
  }
  return settingsScreen(env, now);
}

// Temporary launch limit: 200 people at once (CPU of the free plan is the limit); the rest wait in line and are let in as places free up. Raise with /admin cap N.
const DEFAULT_CAP = 200;
export const capOf = async (env) => Number(await kvGet(env, "user_cap_v2", String(DEFAULT_CAP))) || DEFAULT_CAP;
const isAdmin = (env, uid) => Number(env.OWNER_CHAT_ID) === uid;

// Returns "ok" (active user), or "waiting" (the bot is full and this person is in the queue).
async function register(env, uid) {
  await migrateLegacy(env);
  const u = await getUser(env, uid);
  if (u && u.status === "active") return "ok";
  if (u && u.status === "waiting") return "waiting";
  if (u && u.status === "blocked") { await setStatus(env, uid, "active"); return "ok"; }
  const full = !isAdmin(env, uid) && (await countUsers(env, "active")) >= (await capOf(env));
  await env.DB.prepare("INSERT OR IGNORE INTO users(uid, status, created_at, data) VALUES (?,?,?,'{}')")
    .bind(uid, full ? "waiting" : "active", Date.now()).run();
  return full ? "waiting" : "ok";
}

// Lets waiting people in while there is room (called when the limit grows or somebody leaves).
export async function promoteWaiting(env, now = Date.now()) {
  const room = (await capOf(env)) - (await countUsers(env, "active"));
  if (room <= 0) return 0;
  const rows = (await env.DB.prepare("SELECT uid FROM users WHERE status='waiting' ORDER BY created_at LIMIT ?").bind(room).all()).results;
  for (const r of rows) {
    await setStatus(env, r.uid, "active");
    await enqueue(env, r.uid, { text: "🎉 Для вас освободилось место: бот включён! Нажмите /start, чтобы настроить фильтры." }, now);
  }
  return rows.length;
}

const PRIVACY = [
  "🔐 <b>Какие данные хранит бот</b>", "",
  "• ваш Telegram ID (чтобы присылать уведомления);",
  "• ваши фильтры, скрытые коллекции, алерты и настройки (тихие часы, сводка, пауза);",
  "• служебный список уже отправленных вам лотов, чтобы не повторять уведомления.", "",
  "Имя, номер телефона и сообщения не сохраняются. Данные никому не передаются и не продаются. Бот ничего не покупает и не просит ключи, пароли или деньги.", "",
  "Удалить всё: /delete",
].join("\n");

const welcomeText = async (env) => WELCOME_FREE + ((await payOn(env)) ? WELCOME_PREMIUM_LINE : "");

async function adminCommand(env, chat, arg, now) {
  if (/^news(?: |$)/.test(arg)) return newsSettings(env, chat, arg.slice(4).trim());
  const sw = arg.match(/^(pay|limits)\s+(on|off|test)$/i);
  if (sw && sw[1].toLowerCase() === "limits" && sw[2].toLowerCase() === "off" && await payOn(env)) {
    await send(env, chat, "При открытых продажах лимиты FREE обязательны.");
    return;
  }
  if (sw && !(sw[2].toLowerCase() === "test" && sw[1].toLowerCase() !== "pay")) { const v = sw[2].toLowerCase(); await kvSet(env, sw[1].toLowerCase(), v === "on" ? "1" : v === "test" ? "test" : "0"); await send(env, chat, `✅ ${sw[1]}: ${v}`); return; }
  const as = arg.match(/^asfree\s+(on|off)$/i);
  if (as) { await kvSet(env, "owner_asfree", as[1].toLowerCase() === "on" ? "1" : "0"); await send(env, chat, as[1].toLowerCase() === "on" ? "✅ Для проверки вы теперь на тарифе FREE (как все). Вернуть пожизненный PREMIUM: /admin asfree off" : "✅ Пожизненный PREMIUM владельца снова включён."); return; }
  const te = arg.match(/^tester\s+(\d{1,15})$/i);
  if (te) { const list = new Set((await kvJson(env, "pay_testers", [])).map(Number)); list.add(Number(te[1])); await kvSetJson(env, "pay_testers", [...list]); await send(env, chat, `✅ Тестер добавлен: ${te[1]} (покупает при /admin pay test)`); return; }
  const g = arg.match(/^grant\s+(\d{1,15})\s+(\d{1,4})$/i);
  if (g) { await send(env, chat, await grant(env, g[1], Number(g[2]), now)); return; }
  const rv = arg.match(/^revoke\s+(\d{1,15})$/i);
  if (rv) { await send(env, chat, await revoke(env, rv[1])); return; }
  const rf = arg.match(/^refund\s+([\w-]{4,200})$/i);
  if (rf) { await send(env, chat, esc(await refund(env, rf[1], now))); return; }
  if (/^payments$/i.test(arg)) { await send(env, chat, await paymentsList(env)); return; }
  if (/^subs$/i.test(arg)) { await send(env, chat, await subsSummary(env, now)); return; }
  const m = arg.match(/^cap\s+(\d{1,5})$/i);
  if (m) {
    await kvSet(env, "user_cap_v2", m[1]);
    const n = await promoteWaiting(env, now);
    await send(env, chat, `✅ Лимит пользователей: ${m[1]}.${n ? ` Впустил из очереди: ${n}.` : ""}`);
    return;
  }
  const [active, waiting, blocked] = await Promise.all(["active", "waiting", "blocked"].map((st) => countUsers(env, st)));
  const cycle = await kvJson(env, "cycle", {});
  await send(env, chat, ["🛠 <b>Админ</b>", "",
    `Активных: <b>${active}</b> из ${await capOf(env)}`, `В очереди: <b>${waiting}</b>`, `Заблокировали бота: ${blocked}`,
    `Очередь отправки: ${await backlog(env)}`,
    `Последняя проверка: ${cycle.ok_at ? Math.floor((now - cycle.ok_at) / 60e3) + " мин назад" : "—"}${cycle.error ? ` · ⚠️ ${esc(cycle.error)}` : ""}`, "",
    "Изменить лимит: <code>/admin cap 500</code>"].join("\n"));
}

export async function handleUpdate(root, update, now = Date.now()) {
  await ensureSchema(root);
  if (update.pre_checkout_query) { await onPreCheckout(root, update.pre_checkout_query); return; }
  const returned = update.message?.refunded_payment;
  if (returned && update.message.chat?.type === "private") {
    await onRefundedPayment(root, update.message.chat.id, returned, now);
    return;
  }
  const paid = update.message?.successful_payment;
  if (paid && Number.isInteger(update.message?.chat?.id) && update.message.from?.id === update.message.chat.id) {
    const uid = update.message.chat.id;
    const r = await onSuccessfulPayment(root, uid, paid, now);
    if (r.ok && !r.duplicate) {
      const e = forUser(root, uid, (await getUser(root, uid))?.data ?? "{}");
      const [text, kb] = await premiumScreen(e, now, paid.is_recurring && !paid.is_first_recurring ? "🔄 <b>Подписка продлена, PREMIUM действует ещё 30 дней.</b>" : "✅ <b>Оплата получена, PREMIUM включён.</b> Подписка продлевается автоматически, отменить можно в Telegram → Мои звёзды → Подписки.");
      await send(e, uid, text, kb);
    }
    return;
  }
  const cb = update.callback_query;
  if (cb) {
    const chat = cb.message?.chat?.id;
    const messageId = cb.message?.message_id;
    const data = String(cb.data ?? "").slice(0, 64);
    if (!Number.isInteger(chat) || cb.from?.id !== chat) {
      await answerCallback(root, String(cb.id ?? "")).catch(() => {});
      return;
    }
    const u = await getUser(root, chat);
    if (!u || u.status !== "active") {                      // not registered / waiting: the buttons do nothing
      await answerCallback(root, String(cb.id ?? ""), u?.status === "waiting" ? "Вы в очереди: сообщу, когда освободится место." : "Нажмите /start").catch(() => {});
      return;
    }
    const env = forUser(root, chat, u.data);
    if (data === "u:del") {
      await answerCallback(env, String(cb.id ?? "")).catch(() => {});
      await reply(env, chat, messageId, "⚠️ Удалить все ваши данные: фильтры, алерты и настройки? Уведомления прекратятся.",
        [[{ text: "🗑 Да, удалить", callback_data: "u:del:yes" }, { text: "Отмена", callback_data: "m:home" }]]);
      return;
    }
    if (data === "u:del:yes") {
      await answerCallback(env, String(cb.id ?? "")).catch(() => {});
      await deleteUser(root, chat);
      await promoteWaiting(root, now).catch(() => {});
      await reply(env, chat, messageId, "✅ Все ваши данные удалены. Если захотите вернуться, нажмите /start.");
      return;
    }
    if (data.startsWith("c:w:") || data.startsWith("c:m:") || data === "c:pause") {   // buttons under a card: fast, answer with a toast
      let toast = "";
      try {
        if (data === "c:pause") { await kvSet(env, "pause_until", now + 60 * 60e3); toast = "⏸ Пауза на 1 час. Снять: ⚙️ Настройки"; }
        else toast = await cardAction(env, data);
      } catch { toast = "⚠️ Не получилось, попробуйте ещё раз."; }
      await answerCallback(env, String(cb.id ?? ""), toast).catch(() => {});
      return;
    }
    if (data.startsWith("p:")) {
      await answerCallback(env, String(cb.id ?? "")).catch(() => {});
      if (data === "p:buy") { if (!(await sendInvoice(env, chat, now))) await send(env, chat, "Оплата пока не открыта."); return; }
      const [text, kb] = data === "p:history" ? await historyScreen(env, chat) : await premiumScreen(env, now);
      await reply(env, chat, messageId, text, kb);
      return;
    }
    const toast = data.startsWith("s:pause:") && data !== "s:pause:0" ? "⏸ Пауза включена" : "";
    await Promise.all([answerCallback(env, String(cb.id ?? ""), toast).catch(() => {}), handleCallback(env, chat, messageId, data, now)]);
    return;
  }
  const msg = update.message;
  if (!msg || msg.chat?.type !== "private" || !Number.isInteger(msg.chat?.id)) return;
  const chat = msg.chat.id;
  if (msg.from?.id !== chat) return;
  const env = forUser(root, chat);
  const text = String(msg.text ?? "");
  const command = text.startsWith("/") ? text.split(" ")[0].split("@")[0].toLowerCase() : "";
  const known = (await getUser(root, chat)) !== null;
  const state = await register(root, chat);
  if (state === "waiting") {
    await send(env, chat, "⏳ Сейчас бот заполнен, и вы в очереди. Как только появится место, я напишу вам сам." + await contactLine(env));
    return;
  }
  if (!known && command !== "/start" && command !== "/privacy") await send(env, chat, await welcomeText(env));
  if (command === "/app") {
    await send(env, chat, "🔎 <b>Telegram Market</b> · Настройте отслеживание в каталоге или вставьте ссылку на подарок.\nГрафики минимальной цены и продаж по любой коллекции: 24 часа, неделя, месяц, год и всё время. История копится с запуска бота.",
      [[{ text: "🔎 Открыть Telegram Market", web_app: { url: `${env.APP_URL}/app` } }]]);
    return;
  }
  if (command === "/premium" || command === "/plan") { await send(env, chat, ...(await premiumScreen(env, now))); return; }
  if (command === "/terms") { await send(env, chat, TERMS, [[{ text: "💎 PREMIUM", callback_data: "p:menu" }]]); return; }
  if (command === "/paysupport") { await send(env, chat, PAYSUPPORT); return; }
  if (command === "/purchases") { await send(env, chat, ...(await historyScreen(env, chat))); return; }
  if (command === "/privacy") { await send(env, chat, PRIVACY, [HOME]); return; }
  if (command === "/id") { await send(env, chat, `Ваш Telegram ID: <code>${chat}</code>`); return; }
  if (command === "/delete") {
    await send(env, chat, "⚠️ Удалить все ваши данные: фильтры, алерты и настройки? Уведомления прекратятся.",
      [[{ text: "🗑 Да, удалить", callback_data: "u:del:yes" }, { text: "Отмена", callback_data: "m:home" }]]);
    return;
  }
  if (command === "/admin") {
    if (isAdmin(root, chat)) await adminCommand(env, chat, text.slice(command.length).trim(), now);
    return;
  }
  if (!command) {
    const screen = text ? ((await onAlertText(env, text, now)) ?? (await watch.onText(env, text, now))) : null;
    await send(env, chat, ...(screen ?? await homeScreen(env, now, "Выберите действие кнопками ниже.")));
    return;
  }
  await kvSet(env, "await", "null");   // any command cancels a pending search or price input
  if (command === "/link") return linkCommand(env, chat, text.slice(command.length).trim());
  if (command === "/contact") return contactCommand(env, chat, text.slice(command.length).trim());
  if (command === "/example") {
    await watch.example(env, await watch.exampleName(env, text.slice(command.length).trim()), chat);
    return;
  }
  if (command === "/watch") {
    const args = text.slice(command.length).trim().slice(0, 300);
    if (args) await send(env, chat, await watch.add(env, args), [[{ text: "🎯 Мои фильтры", callback_data: "m:filters" }]]);
    else await send(env, chat, ...(await watch.listScreen(env)));
    return;
  }
  if (command === "/start") {
    if (!known) await send(env, chat, ...(await homeScreen(env, now, await welcomeText(env))));
    else
    {const wasOff = (await kvGet(env, "active", "1")) !== "1";
    await kvSet(env, "active", "1");
    await send(env, chat, ...(await homeScreen(env, now, wasOff ? "🔔 Уведомления снова включены." : "")));}
    return;
  }
  if (command === "/stop") {
    await kvSet(env, "active", "0");
    await send(env, chat, ...(await homeScreen(env, now, "🔕 Уведомления выключены. Включить: /start или ⚙️ Настройки.")));
    return;
  }
  if (command === "/deals") return dealsFlow(env, chat, null, now, false);
  if (command === "/alert") {
    const arg = text.slice(command.length).trim();
    if (!arg) await send(env, chat, ...(await alertsScreen(env)));
    else {
      const res = await addAlert(env, arg);
      await send(env, chat, res.text, [[{ text: "🔔 Мои алерты", callback_data: "pa:menu" }]]);
    }
    return;
  }
  if (command === "/digest") return digestNow(env, chat, now);
  if (command === "/quiet") {
    await send(env, chat, ...(await quietCommand(env, text.slice(command.length), now)));
    return;
  }
  if (command === "/templates") {
    await send(env, chat, ...(await watch.templatesScreen(env)));
    return;
  }
  const screen = { "/status": "status", "/help": "help", "/settings": "settings", "/menu": "home" }[command];
  await send(env, chat, ...(await (screens[screen] ?? homeScreen)(env, now)));
}

// /deals takes a few seconds on a cold cache: show a placeholder first (commands), or refresh in place (buttons).
async function dealsFlow(env, chat, messageId, now, force) {
  let target = messageId;
  if (messageId == null) {
    const placeholder = await send(env, chat, "⏳ Ищу лучшие предложения…");
    target = placeholder?.message_id ?? null;
  }
  const [text, kb] = await dealsScreen(env, now, force);
  await reply(env, chat, target, text, kb);
}

// /digest: build the summary right now (also resets tomorrow's price comparison).
async function digestNow(env, chat, now) {
  const placeholder = await send(env, chat, "⏳ Собираю сводку…");
  const [text, kb] = await buildDigest(env, new (await import("./portals.js")).Portals(env), now);
  await reply(env, chat, placeholder?.message_id ?? null, text, kb);
}

async function contactLine(env) {
  return `\n📩 Вопросы и идеи: @${esc(await contactOf(env))}`;
}

async function contactCommand(env, chat, arg) {
  const current = await contactOf(env);
  if (!arg || !isAdmin(env, chat)) {
    await send(env, chat, `📩 Вопросы, идеи и сообщения об ошибках — автору: @${esc(current)}` +
      (isAdmin(env, chat) ? "\n\nИзменить: <code>/contact @юзернейм</code> · вернуть стандартный: <code>/contact reset</code>" : ""),
      [contactButton(current)]);
    return;
  }
  if (arg.toLowerCase() === "reset") {
    await kvSet(env, "contact", "");
    await send(env, chat, "Вернул стандартный контакт.");
    return;
  }
  const name = arg.replace(/^(https?:\/\/)?(t\.me\/|telegram\.me\/)?@?/i, "").replace(/\/+$/, "");
  if (!USERNAME.test(name)) {
    await send(env, chat, "⚠️ Не похоже на юзернейм Telegram. Он состоит из 5–32 латинских букв, цифр и «_», начинается с буквы. Например: <code>/contact @username</code>");
    return;
  }
  await kvSet(env, "contact", name);
  await send(env, chat, `✅ Сохранил: @${esc(name)}. Проверьте: /help`, [contactButton(name)]);
}

async function linkCommand(env, chat, arg) {
  if (!arg) {
    await send(env, chat, `🔗 Ссылка на лот Portals сейчас: <code>${esc(await watch.linkTemplate(env))}</code>\n\n` +
      "Если кнопка «Открыть на Portals» открывает не сам лот, пришлите <code>/link ссылка</code>, где вместо идентификатора лота стоит {id}. " +
      "Например: <code>/link https://t.me/portals/market?startapp=gift_{id}</code>\n<code>/link reset</code> — вернуть стандартную.");
  } else if (arg.toLowerCase() === "reset") {
    await kvSet(env, "link_template", "");
    await send(env, chat, "Вернул стандартную ссылку на лот.");
  } else {
    const problem = watch.validateTemplate(arg);
    if (problem) await send(env, chat, "⚠️ " + esc(problem));
    else { await kvSet(env, "link_template", arg); await send(env, chat, "✅ Сохранил. Проверьте кнопку на примере: /example"); }
  }
}

async function handleCallback(env, chat, messageId, data, now) {
  if (data.startsWith("wf:")) {
    const out = await watch.onCallback(env, data);
    if (out) await reply(env, chat, messageId, out[0], out[1]);
    return;
  }
  if (data.startsWith("pa:")) {
    await reply(env, chat, messageId, ...(await onAlertAction(env, data)));
    return;
  }
  if (data === "g:now") {
    await digestNow(env, chat, now);
    return;
  }
  if (data.startsWith("g:")) {
    await reply(env, chat, messageId, ...(await onDigestAction(env, data)));
    return;
  }
  if (data.startsWith("q:")) {
    await reply(env, chat, messageId, ...(await onQuietAction(env, data, now)));
    return;
  }
  if (data === "x:menu") {
    await reply(env, chat, messageId, ...(await mutedScreen(env)));
    return;
  }
  if (data.startsWith("x:")) {
    await reply(env, chat, messageId, ...(await onMutedAction(env, data)));
    return;
  }
  if (data.startsWith("t:")) {
    await reply(env, chat, messageId, ...(await watch.onTemplate(env, data)));
    return;
  }
  if (data === "d:refresh" || data === "m:deals") {
    await dealsFlow(env, chat, messageId, now, data === "d:refresh");
    return;
  }
  if (data.startsWith("f:")) {
    await reply(env, chat, messageId, ...(await watch.onFilterAction(env, data)));
    return;
  }
  if (data.startsWith("s:")) {
    await reply(env, chat, messageId, ...(await onSetting(env, data, now)));
    return;
  }
  // Buttons under a card never edit the card itself: it stays in the chat.
  if (data === "m:app") {
    await send(env, chat, "🔎 <b>Telegram Market</b> · Настройте отслеживание в каталоге или вставьте ссылку на подарок.\nГрафики по любой коллекции: 24 часа, неделя, месяц, год и всё время.",
      [[{ text: "🔎 Открыть Telegram Market", web_app: { url: `${env.APP_URL}/app` } }]]);
    return;
  }
  if (data === "c:filters") {
    await send(env, chat, ...(await watch.listScreen(env)));
    return;
  }
  if (data === "watch:example") {
    await watch.example(env, await watch.exampleName(env, ""), chat);
    return;
  }
  // Older buttons still sitting in the chat keep working.
  if (data === "watch:menu") {                    // old cards: open filters as a new message
    await send(env, chat, ...(await watch.listScreen(env)));
    return;
  }
  const legacy = { "menu:main": "home", "menu:status": "status", "menu:help": "help" };
  const name = data.startsWith("m:") ? data.slice(2) : legacy[data];
  if (data.startsWith("watch:del:")) {
    await watch.remove(env, data.split(":")[2].slice(0, 16));
    await reply(env, chat, messageId, ...(await watch.listScreen(env, "🗑 Фильтр удалён.")));
    return;
  }
  if (data === "menu:stop" || data === "menu:start") {
    await kvSet(env, "active", data === "menu:start" ? "1" : "0");
    await reply(env, chat, messageId, ...(await homeScreen(env, now)));
    return;
  }
  if (screens[name]) await reply(env, chat, messageId, ...(await screens[name](env, now)));
}
