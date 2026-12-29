// Tariffs: FREE and PREMIUM (150 Telegram Stars for 30 days). NOTHING here changes the bot until the owner switches it on:
//   kv "pay"    = "1"  → people can buy PREMIUM (invoice, pre-checkout, activation)
//   kv "limits" = "1"  → FREE limits are enforced (public sales also enforce limits)
// The owner has PREMIUM for life. Expiry is computed from the stored date (plan_until), so there is no job that could miss a downgrade.
import { kvGet, kvSet, kvJson } from "./db.js";

export const PRICE_STARS = 150;
export const PERIOD_DAYS = 30;
const DAY = 86400e3;

export const PLANS = {
  free: { name: "FREE", collections: 2, dailyCards: 5, intervalMin: 300, advancedFilters: false, priceAlerts: false, historyDays: 30, queue: 0 },
  premium: { name: "PREMIUM", collections: Infinity, dailyCards: Infinity, intervalMin: 0, advancedFilters: true, priceAlerts: true, historyDays: Infinity, queue: 1 },
};

// kv "pay": "0" closed · "test" only the owner and the people in kv "pay_testers" can buy (1 Star, refundable) · "1" open to everyone.
export const TEST_PRICE = 1;
export const payMode = async (env) => { const v = await kvGet(env, "pay", "0"); return v === "1" || v === "test" ? v : "0"; };
export const payOn = async (env) => (await payMode(env)) === "1";
export async function canBuy(env, uid) {
  const m = await payMode(env);
  if (m === "1") return true;
  if (m !== "test") return false;
  return Number(env.OWNER_CHAT_ID) === Number(uid) || (await kvJson(env, "pay_testers", [])).map(Number).includes(Number(uid));
}
export const priceFor = async (env) => ((await payMode(env)) === "test" ? TEST_PRICE : PRICE_STARS);
export const PAID_AMOUNTS = [PRICE_STARS, TEST_PRICE];
export const limitsOn = async (env) => (await kvGet(env, "limits", "0")) === "1" || await payOn(env);
export const isOwner = (env) => env.uid !== undefined && Number(env.OWNER_CHAT_ID) === Number(env.uid);

// { premium, until, lifetime, plan }. `until` is when PREMIUM ends (ms), 0 for FREE.
export async function planOf(env, now = Date.now()) {
  if (isOwner(env) && (await kvGet(env, "owner_asfree", "0")) !== "1") return { premium: true, lifetime: true, until: 0, plan: PLANS.premium };
  const until = Number(await kvGet(env, "plan_until", "0")) || 0;
  return until > now ? { premium: true, lifetime: false, until, plan: PLANS.premium } : { premium: false, lifetime: false, until: 0, plan: PLANS.free };
}

// What the person's tariff allows, or the full PREMIUM set while limits are not switched on.
export async function allowance(env, now = Date.now()) {
  const p = await planOf(env, now);
  if (p.premium || !(await limitsOn(env))) return { ...p, limits: PLANS.premium, enforced: false };
  return { ...p, limits: PLANS.free, enforced: true };
}

const norm = (s) => String(s ?? "").trim().toLowerCase();
const advanced = (f) => Boolean(f.model || f.backdrop || f.symbol || f.discount || f.pattern);

// Filters that count for this tariff: the first `collections` named collections, no "any collection" filter, no model/backdrop/pattern/discount.
export function usableFilters(items, limits) {
  if (limits.collections === Infinity && limits.advancedFilters) return items;
  const seen = new Set();
  return items.filter((f) => {
    if (!limits.advancedFilters && advanced(f)) return false;
    if (!f.name) return limits.collections === Infinity;
    const k = norm(f.name);
    if (seen.has(k)) return true;
    if (seen.size >= limits.collections) return false;
    seen.add(k);
    return true;
  });
}

export const fmtDate = (t, tz = 6) => { const d = new Date(t + tz * 3600e3); return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`; };

// Statement that extends PREMIUM by `days` from the later of "now" and the current end. Used inside a batch together with the payment row.
// `afterInsert` makes it a no-op unless the previous statement of the batch changed a row (see changes() in pay.js).
export const extendSql = (env, uid, days, now, afterInsert = false) => env.DB.prepare(
  `UPDATE users SET data = json_set(data, '$."plan_until"',
     (CASE WHEN COALESCE(json_extract(data, '$."plan_until"'), 0) > ? THEN json_extract(data, '$."plan_until"') ELSE ? END) + ?) WHERE uid=?${afterInsert ? " AND changes() > 0" : ""}`)
  .bind(now, now, days * DAY, Number(uid));
