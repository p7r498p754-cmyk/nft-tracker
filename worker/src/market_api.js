import { forUser, getUser, kvJson, kvGet } from "./db.js";
import { options, filters, MAX_FILTERS, DISCOUNTS } from "./editor.js";
import { allowance, usableFilters } from "./plans.js";
import { hasPortals } from "./portals.js";
import { shortName } from "./card.js";

export const FEATURED = ["Plush Pepe", "Ginger Cookie", "Durov's Cap", "Pet Snake"];
export const snapshotKey = name => "tg:lots:" + shortName(name);
export const fresh = (at, now) => at > 0 && now - at < 30 * 60e3;
const reply = (data, status = 200) => Response.json(data, {status, headers:{"cache-control":"no-store"}});
const fail = (error, status = 400) => reply({error}, status);
const idOf = () => crypto.randomUUID().slice(0, 8);
const fingerprint = f => JSON.stringify(["name","market","min","max","fromNo","toNo","pattern","model","backdrop","symbol","discount"]
  .map(k => String(f[k] || (k === "market" ? "portals" : "")).toLowerCase()));

async function parseFilter(env, input, names, old) {
  if (!input || typeof input !== "object" || !names.includes(input.name)) return "Выберите коллекцию из списка.";
  const {name, market} = input;
  if (!["telegram","portals","fragment","any"].includes(market)) return "Выберите маркет.";
  if (market === "telegram" && !env.TELEGRAM_MARKET_SECRET) return "Сборщик Telegram Market пока не подключён.";
  const item = {id:old?.id || idOf(), name, market};
  if (old?.paused) item.paused = true;
  for (const k of ["min","max","fromNo","toNo"]) {
    if (input[k] == null || input[k] === "") continue;
    const integer = k.endsWith("No") || market === "telegram";
    const value = String(input[k]).replace(",",".");
    if (!["string","number"].includes(typeof input[k]) || !/^\d{1,9}(?:\.\d{1,6})?$/.test(value) ||
        Number(value) <= 0 || (integer && !Number.isInteger(+value)))
      return integer ? "Номер и цена в Stars должны быть целыми и больше нуля." : "Проверьте цену.";
    item[k] = String(+value);
  }
  if (+item.min > +item.max || +item.fromNo > +item.toNo) return "Значение «от» больше «до».";
  if (input.pattern) {
    if (!["mirror","same"].includes(input.pattern)) return "Неизвестный тип номера.";
    item.pattern = input.pattern;
  }
  if (input.discount != null && input.discount !== "") {
    if (!["number","string"].includes(typeof input.discount) || !/^[1-9]\d?$/.test(String(input.discount)) ||
        (market !== "telegram" && !DISCOUNTS.includes(Number(input.discount)))) return "Недоступная скидка.";
    item.discount = Number(input.discount);
  }
  for (const [k,kind] of [["model","mdl"],["backdrop","bd"],["symbol","sym"]]) {
    const v = input[k];
    if (!v) continue;
    if (typeof v !== "string" || v.length > 80 || !(await options(env,kind,name)).includes(v) && !(old?.name === name && old[k] === v))
      return "Выберите характеристику из каталога.";
    item[k] = v;
  }
  return item;
}

async function feed(env, now) {
  if (!env.TELEGRAM_MARKET_SECRET) return [];
  const batches = await Promise.all(FEATURED.map(name => kvJson(env,snapshotKey(name),null)));
  return batches.filter(b => b && fresh(b.at,now)).flatMap(b => b.lots.map(l => ({...l,at:b.at})));
}

// Called after Telegram initData verification. No uid or tariff is taken from the body.
export async function marketApi(env, uid, request, now) {
  if (!Number.isSafeInteger(uid) || uid < 1) return fail("Откройте приложение в Telegram.",401);
  const u = await getUser(env,uid);
  const e = forUser(env,uid,u?.data ?? "{}");
  const cycle = await kvJson(env,"cycle",{});
  const portals = hasPortals(env) && !cycle.portalsReason;
  const a = await allowance(e,now);
  const items = await filters(e);
  const names = await options(env,"nft");
  if (env.TELEGRAM_MARKET_SECRET) {
    for (const n of FEATURED) if (!names.includes(n)) names.push(n);
    names.sort((a,b)=>a.localeCompare(b,"en"));
  }
  const raw = await kvGet(e,"watch_filters","[]");
  const revision = async s => {
    const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  };
  const state = async (rows, saved) => {
    const ok = new Set(usableFilters(rows,a.limits));
    return {filters:rows.map(f=>({...f,locked:!ok.has(f)})), revision:await revision(saved),
      portals, connected:Boolean(env.TELEGRAM_MARKET_SECRET), advanced:a.limits.advancedFilters, limit:MAX_FILTERS,
      active:u?.status === "active", notifications:await kvGet(e,"active","1")==="1" && Number(await kvGet(e,"pause_until","0"))<=now,
      muted:await kvJson(e,"muted",[])};
  };
  if (request.method === "GET") {
    const name = new URL(request.url).searchParams.get("traits");
    if (name) {
      if (!names.includes(name)) return fail("Нет такой коллекции.");
      const [model,backdrop,symbol] = await Promise.all(["mdl","bd","sym"].map(k=>options(env,k,name)));
      return reply({model,backdrop,symbol});
    }
    const meta = await kvJson(env,"telegram",{});
    return reply({...await state(items,raw),names, lots:await feed(env,now), last:meta.ok_at || null,
      fresh:!meta.error && fresh(meta.ok_at,now),now});
  }
  if (request.method !== "POST") return fail("Метод недоступен.",405);
  if (u?.status !== "active") return fail("Сначала отправьте /start боту.",403);
  const text = await request.text();
  if (text.length > 4096) return fail("Слишком большой запрос.",413);
  let b;
  try { b = JSON.parse(text); } catch { return fail("Некорректный запрос."); }
  const conflict = () => fail("Фильтры изменились. Обновите список и повторите.",409);
  if (!b || b.revision !== await revision(raw)) return conflict();
  const i = items.findIndex(f=>f.id === b.id);
  if (b.action !== "add" && i < 0) return conflict();
  const next = items.slice();
  let changed;
  if (b.action === "delete") next.splice(i,1);
  else if (b.action === "pause" && typeof b.paused === "boolean") {
    changed = next[i] = {...items[i],paused:b.paused};
  } else if (b.action === "add" || b.action === "edit") {
    const edit = b.action === "edit";
    if (!edit && items.length >= MAX_FILTERS) return fail("Достигнут лимит фильтров.");
    changed = await parseFilter(env,b.filter,names,edit ? items[i] : null);
    if (typeof changed === "string") return fail(changed);
    if (!portals && !edit && (changed.market === "portals" || (changed.market !== "telegram" && changed.discount)))
      return fail("Portals на паузе. Выберите Telegram Market или Fragment без скидки.");
    if (items.some((f,j)=>(!edit || j!==i) && fingerprint(f) === fingerprint(changed))) return fail("Такой фильтр уже есть.");
    if (edit) next[i]=changed;
    else next.push(changed);
  } else return fail("Неизвестное действие.");
  const allowed = usableFilters(next,a.limits);
  if (changed && !(b.action === "pause" && changed.paused) &&
      (!allowed.includes(changed) || usableFilters(items,a.limits).some(f=>next.includes(f) && !allowed.includes(f))))
    return fail("FREE поддерживает две коллекции и базовые условия. Для остальных нужен PREMIUM.",403);
  // Compare only watch_filters, so concurrent payment and preference updates survive.
  const saved = JSON.stringify(next);
  const r = await env.DB.prepare(`UPDATE users SET data=json_set(data,'$.watch_filters',?)
    WHERE uid=? AND status='active' AND COALESCE(json_extract(data,'$.watch_filters'),'[]')=?`).bind(saved,uid,raw).run();
  if (!r.meta.changes) return conflict();
  return reply(await state(next,saved));
}
