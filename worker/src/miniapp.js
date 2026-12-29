import { marketApi } from "./market_api.js";
import { DEAL_PAGE, assess } from "./deal.js";
// Telegram Mini App: price analytics per collection. Page at /app, data at /api/* (only for people opened from Telegram).
import { kvJson, kvSetJson, ensureSchema } from "./db.js";
import { catalogOf, options } from "./editor.js";
import { shortName } from "./card.js";
import { PERIODS, series, seriesFiltered } from "./history.js";
import { PAGE } from "./miniapp_page.js";
import { TARIFF_PAGE } from "./tariff_page.js";
import { coinChart } from "./coinchart.js";
import { forUser, getUser } from "./db.js";
import { allowance, PLANS, planOf, canBuy, priceFor, limitsOn, fmtDate, PERIOD_DAYS } from "./plans.js";
import { tg } from "./telegram.js";
import { subscriptionLink } from "./pay.js";
import { bestList } from "./best.js";
import { ratesOf } from "./portfolio.js";
import { addGift, editGift, deleteGift, wipe, setAlerts, portfolioView, portfolioChart, giftDetail } from "./portfolio.js";

const q = async (env, sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const hmac = async (key, msg) => crypto.subtle.sign("HMAC",
  await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), msg);

// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
export async function validInitData(env, initData, now = Date.now()) {
  try {
    const p = new URLSearchParams(String(initData ?? ""));
    const hash = p.get("hash");
    const date = Number(p.get("auth_date"));
    if (!env.TELEGRAM_BOT_TOKEN || !hash || !Number.isSafeInteger(date) ||
        date > now / 1000 + 60 || now / 1000 - date > 86400) return false;
    if (new Set(p.keys()).size !== p.size || [...p].some(([k,v])=>/[\r\n=]/.test(k)||/[\r\n]/.test(v))) return false;
    p.delete("hash");
    const text = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
    const enc = new TextEncoder();
    const secret = await hmac(enc.encode("WebAppData"), enc.encode(env.TELEGRAM_BOT_TOKEN));
    return hex(await hmac(secret, enc.encode(text))) === hash;
  } catch { return false; }
}

// Listing counts from the hourly crawler (GitHub Actions). Authenticated with a secret derived from the bot token.
export async function ingest(request, env, now = Date.now()) {
  if (!env.TELEGRAM_BOT_TOKEN) return new Response("forbidden", { status: 403 });
  const enc = new TextEncoder();
  const want = hex(await crypto.subtle.digest("SHA-256", enc.encode("ingest:" + env.TELEGRAM_BOT_TOKEN)));
  const got = String(request.headers.get("x-ingest-secret") ?? "");
  if (got.length !== want.length || ![...want].every((c, i) => c === got[i])) return new Response("forbidden", { status: 403 });
  let body;
  try { body = JSON.parse(await request.text()); } catch { return new Response("bad request", { status: 400 }); }
  const clean = (m) => Object.fromEntries(Object.entries(m && typeof m === "object" ? m : {}).slice(0, 500)
    .filter(([k, v]) => /^[a-z0-9_]{1,60}$/.test(k) && Array.isArray(v) && Number.isInteger(v[0]) && v[0] >= 0 && v[0] <= 1e6)
    .map(([k, v]) => [k, [v[0], Boolean(v[1])]]));
  await ensureSchema(env);
  // Sample gift numbers per collection (model/backdrop/symbol → number): merged with what is already known, one batch.
  const samples = body.samples && typeof body.samples === "object" ? body.samples : {};
  const known = new Map((await q(env, "SELECT k, v FROM kv WHERE k LIKE 'samples:%'")).map((r) => [r.k.slice(8), r.v]));
  const stmts = [];
  for (const [k, kinds] of Object.entries(samples).slice(0, 300)) {
    if (!/^[a-z0-9_]{1,60}$/.test(k) || !kinds || typeof kinds !== "object") continue;
    let cur = {}; try { cur = JSON.parse(known.get(k) ?? "{}"); } catch { /* start over */ }
    for (const kind of ["model", "backdrop", "symbol"]) {
      const add = kinds[kind];
      if (!add || typeof add !== "object") continue;
      cur[kind] = { ...(cur[kind] ?? {}), ...Object.fromEntries(Object.entries(add).slice(0, 400).filter(([n, v]) => n.length <= 80 && Number.isInteger(v) && v > 0 && v < 1e9)) };
    }
    stmts.push(env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind("samples:" + k, JSON.stringify(cur)));
  }
  // Whole gifts currently for sale (number, model, backdrop, symbol): replaced each time, they are only for previewing a combination.
  const combos = body.combos && typeof body.combos === "object" ? body.combos : {};
  for (const [k, list] of Object.entries(combos).slice(0, 300)) {
    if (!/^[a-z0-9_]{1,60}$/.test(k) || !Array.isArray(list)) continue;
    const ok = list.slice(0, 120).filter((r) => Array.isArray(r) && Number.isInteger(r[0]) && r[0] > 0 && r[0] < 1e9)
      .map((r) => [r[0], ...[1, 2, 3].map((i) => String(r[i] ?? "").slice(0, 80))]);
    if (ok.length) stmts.push(env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind("combos:" + k, JSON.stringify(ok)));
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  const prev = await kvJson(env, "listed", {});
  const p = clean(body.portals), f = clean(body.fragment);
  await kvSetJson(env, "listed", { at: now, portals: Object.keys(p).length ? p : prev.portals ?? {}, fragment: Object.keys(f).length ? f : prev.fragment ?? {} });
  return new Response(JSON.stringify({ ok: true, portals: Object.keys(p).length, fragment: Object.keys(f).length }), { headers: { "content-type": "application/json" } });
}

export async function auditEndpoint(request, env, now = Date.now()) {
  if (!env.TELEGRAM_BOT_TOKEN) return new Response("forbidden", { status: 403 });
  const enc = new TextEncoder();
  const want = hex(await crypto.subtle.digest("SHA-256", enc.encode("ingest:" + env.TELEGRAM_BOT_TOKEN)));
  const got = String(request.headers.get("x-ingest-secret") ?? "");
  if (got.length !== want.length || ![...want].every((c, i) => c === got[i])) return new Response("forbidden", { status: 403 });
  await ensureSchema(env);
  const { audit } = await import("./audit.js");
  return new Response(JSON.stringify(await audit(env, now), null, 1), { headers: { "content-type": "application/json" } });
}

// Read-only, one page of one table per request (see backup.js). Same secret as the audit.
export async function backupEndpoint(request, env) {
  if (!env.TELEGRAM_BOT_TOKEN) return new Response("forbidden", { status: 403 });
  const enc = new TextEncoder();
  const want = hex(await crypto.subtle.digest("SHA-256", enc.encode("ingest:" + env.TELEGRAM_BOT_TOKEN)));
  const got = String(request.headers.get("x-ingest-secret") ?? "");
  if (got.length !== want.length || ![...want].every((c, i) => c === got[i])) return new Response("forbidden", { status: 403 });
  await ensureSchema(env);
  const { dumpPage } = await import("./backup.js");
  const u = new URL(request.url);
  try { return new Response(JSON.stringify(await dumpPage(env, String(u.searchParams.get("t") ?? ""), u.searchParams.get("after"))), { headers: { "content-type": "application/json", "cache-control": "no-store" } }); }
  catch (e) { return new Response(String(e?.message ?? e), { status: 400 }); }
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function miniApp(request, env, now = Date.now()) {
  const url = new URL(request.url);
  const tariff = url.pathname === "/tariff" || (url.pathname === "/app" && url.searchParams.get("tab") === "tariff");
  const page = tariff ? TARIFF_PAGE : url.pathname === "/deal" ? DEAL_PAGE : url.pathname === "/app" ? PAGE : null;
  if (page) return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy":"no-referrer", "x-content-type-options":"nosniff",
    "permissions-policy":"camera=(), microphone=(), geolocation=()",
    "content-security-policy":"base-uri 'none'; object-src 'none'; form-action 'none'; connect-src 'self' https://nft.fragment.com https://*.telegram.org; script-src 'unsafe-inline' https://telegram.org/js/telegram-web-app.js https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js" } });
  if (!url.pathname.startsWith("/api/")) return null;
  if (!(await validInitData(env, request.headers.get("x-init-data"), now))) return json({ error: "auth" }, 401);
  await ensureSchema(env);            // the history table may not exist yet if no scan has run on this deployment
  let uid = 0; try { uid = Number(JSON.parse(new URLSearchParams(request.headers.get("x-init-data")).get("user") ?? "{}").id) || 0; } catch { /* no person */ }
  try { return await api(url, env, now, uid, request); } catch (e) { return json({ error: "internal error" }, 500); }
}

async function personEnv(env, uid) { const u = uid ? await getUser(env, uid) : null; return u ? forUser(env, uid, u.data) : null; }

// "Мои NFT": every route checks PREMIUM on the server. Deleting one's own data stays possible after PREMIUM ends.
async function nftApi(url, env, now, uid, request) {
  if (!uid) return json({ error: "auth" }, 401);
  const e = await personEnv(env, uid);
  const premium = e ? (await planOf(e, now)).premium : false;
  const path = url.pathname.slice(9);
  const post = request?.method === "POST";
  let body = {};
  if (post) { try { body = JSON.parse((await request.text()).slice(0, 4000)) ?? {}; } catch { return json({ error: "bad request" }, 400); } }
  if (path === "status") return json({ premium, count: (await env.DB.prepare("SELECT count(*) AS n FROM portfolio WHERE uid=?").bind(uid).first()).n });
  if (path === "delete" && post) return json(await deleteGift(env, uid, body.gid));
  if (path === "wipe" && post) return json(await wipe(env, uid));
  if (!premium) return json({ error: "premium" }, 403);
  const names = catalogOf(env).collections ?? [];
  if (path === "list") return json(await portfolioView(env, uid, now));
  if (path === "chart") return json(await portfolioChart(env, uid, String(url.searchParams.get("p") ?? "30d"), now));
  if (path === "gift") { const r = await giftDetail(env, uid, String(url.searchParams.get("g") ?? ""), String(url.searchParams.get("p") ?? "7d"), now); return json(r, r.error ? 404 : 200); }
  if (!post) return json({ error: "not found" }, 404);
  const done = (r) => json(r, r.error ? 400 : 200);
  if (path === "add") return done(await addGift(env, uid, body, names, now));
  if (path === "edit") return done(await editGift(env, uid, body, now));
  if (path === "alerts") return done(await setAlerts(env, uid, body));
  return json({ error: "not found" }, 404);
}

async function api(url, env, now, uid = 0, request = null) {
  if (url.pathname === "/api/watch") return marketApi(env, uid, request, now);
  if (url.pathname === "/api/deal" || url.pathname === "/api/deal/options") {
    const user = await personEnv(env, uid);
    if (!user || !(await planOf(user, now)).premium) return json({ error: "Оценка доступна с PREMIUM. Подключить подписку можно в меню бота." }, 403);
    if (url.pathname.endsWith("/options")) {
      const collections = catalogOf(env).collections;
      const name = url.searchParams.get("name");
      if (!name) return json({ collections });
      if (!collections.includes(name)) return json({ error: "Коллекция не найдена." }, 400);
      const [model, backdrop, symbol] = await Promise.all(["mdl", "bd", "sym"].map(kind => options(env, kind, name)));
      return json({ model, backdrop, symbol });
    }
    const result = await assess(env, catalogOf(env).collections, url.searchParams, now);
    return json(result, result.error ? 400 : 200);
  }
  if (url.pathname.startsWith("/api/nft/")) return nftApi(url, env, now, uid, request);
  if (url.pathname === "/api/me") {
    const e = await personEnv(env, uid);
    const p = e ? await planOf(e, now) : { premium: false, lifetime: false, until: 0 };
    return json({ premium: p.premium, lifetime: p.lifetime, until: p.until, until_text: p.until ? fmtDate(p.until) : null, pay: uid ? await canBuy(env, uid) : false, limits: await limitsOn(env), price: await priceFor(env), days: PERIOD_DAYS });
  }
  if (url.pathname === "/api/invoice") {
    if (!uid || !(await canBuy(env, uid))) return json({ error: "closed" }, 403);
    const link = await subscriptionLink(env, uid);
    return json({ url: link });
  }
  if (url.pathname === "/api/collections") {
    const paused = Boolean((await kvJson(env,"cycle",{})).portalsReason);
    const floors = paused ? {} : (await kvJson(env, "floors", null))?.map ?? {};
    const thumbs = await kvJson(env, "thumbs", {});
    const rates = await kvJson(env, "rates", null);
    const listed = await kvJson(env, "listed", {});
    // Change of the lowest price since the previous day (last value of each day).
    const days = (await env.DB.prepare("SELECT DISTINCT day FROM daily ORDER BY day DESC LIMIT 2").all()).results.map((r) => r.day);
    const chg = new Map();
    if (days.length === 2) {
      const cur = new Map(), prev = new Map();
      for (const r of (await env.DB.prepare("SELECT day, k, floor_last FROM daily WHERE day IN (?,?) AND floor_last>0").bind(days[0], days[1]).all()).results) {
        (r.day === days[0] ? cur : prev).set(r.k, r.floor_last);
      }
      for (const [k, v] of cur) if (prev.get(k) > 0) chg.set(k, Math.round(((v / prev.get(k) - 1) * 100) * 10) / 10);
    }
    const rows = (await options(env,"nft")).map((name) => { const k = shortName(name);
      return { k, name, floor: floors[k] ?? null, lots: { portals: paused ? null : listed.portals?.[k] ?? null, fragment: listed.fragment?.[k] ?? null }, img: thumbs[k] ?? `https://fragment.com/file/gifts/${k}/thumb.webp`, chg: chg.get(k) ?? null }; });
    return json({ paused, collections: rows.sort((a, b) => a.name.localeCompare(b.name)), periods: Object.keys(PERIODS), lots_at: listed.at ?? null, rate: rates?.gram_rub > 0 && rates?.star_rub > 0 ? rates.gram_rub / rates.star_rub : null });
  }
  if (url.pathname === "/api/best") {                  // PREMIUM only, checked here on the server
    const e = uid ? await personEnv(env, uid) : null;
    if (!e || !(await planOf(e, now)).premium) return json({ error: "premium" }, 403);
    const r = await bestList(env, catalogOf(env).collections ?? [], now);
    return json({ at: r.at, items: r.items, rates: await ratesOf(env) });
  }
  if (url.pathname === "/api/crypto") {
    const c = await kvJson(env, "crypto", null);
    const r = await kvJson(env, "rates", null);
    const k = c?.usd_rub > 0 ? c.usd_rub : null;
    return json({ at: c?.at ?? null, usd_rub: k, fiat: c?.fiat ?? [], rows: (c?.rows ?? []).map((r) => ({ ...r, rub: k ? r.usd * k : null })), gram_rub: r?.gram_rub ?? null, star_rub: r?.star_rub ?? null });
  }
  if (url.pathname === "/api/coinchart") {
    const sym = String(url.searchParams.get("s") ?? "").toUpperCase();
    const r = await coinChart(env, sym, String(url.searchParams.get("p") ?? "1d"));
    if (r.error) return json({ error: r.error }, r.status);
    const c = await kvJson(env, "crypto", null);
    const k = c?.usd_rub > 0 ? c.usd_rub : null;
    if (r.rub) return json({ cur: "RUB", pts: r.pts });                 // already in rubles (dollar, Stars)
    let f = k ?? 1;
    if (sym === "STARS") {                                                  // Stars: Toncoin's price shape scaled to today's Stars rate
      const rt = await kvJson(env, "rates", null);
      if (!(rt?.gram_rub > 0 && rt?.star_rub > 0) || !k) return json({ error: "курс Stars недоступен" }, 404);
      f = k * rt.star_rub / rt.gram_rub;
    }
    return json({ cur: k ? "RUB" : "USD", pts: r.pts.map(([t, ...v]) => [t, ...v.map((x) => x * f)]), est: sym === "STARS" });
  }
  if (url.pathname === "/api/attrs") {
    const k = String(url.searchParams.get("k") ?? "").slice(0, 80);
    const cat = catalogOf(env);
    const name = (await options(env,"nft")).find((n) => shortName(n) === k);
    if (!name) return json({ error: "not found" }, 404);
    let sm = {}; try { sm = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind("samples:" + k).first())?.v ?? "{}"); } catch { /* no pictures yet */ }
    const opt = (kind, list) => list.map((n) => ({ n, num: sm[kind]?.[n] ?? null }));
    let combos = []; try { combos = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind("combos:" + k).first())?.v ?? "[]"); } catch { /* none */ }
    const colors = await backdropColors(env);
    const bds = opt("backdrop", await options(env,"bd",name)).map((o) => (colors[o.n] ? { ...o, c: colors[o.n] } : o));
    return json({ name, combos, models: opt("model", await options(env,"mdl",name)), backdrops: bds, symbols: opt("symbol", await options(env,"sym",name)) });
  }
  if (url.pathname === "/api/series") {
    const k = String(url.searchParams.get("k") ?? "").slice(0, 80);
    let period = url.searchParams.get("p") ?? "7d";
    if (!k || !Object.hasOwn(PERIODS, period)) return json({ error: "bad request" }, 400);
    const e = await personEnv(env, uid);
    let limited = false;                                // FREE (once limits are on): history is clamped to 30 days instead of an error
    if (period !== "all" && PERIODS[period] > PLANS.free.historyDays && (e ? (await allowance(e, now)).enforced : await limitsOn(env))) { period = "30d"; limited = true; }
    const f = Object.fromEntries([["model", "m"], ["backdrop", "b"], ["symbol", "s"]].map(([key, q]) => [key, String(url.searchParams.get(q) ?? "").slice(0, 80)]));
    if (f.model || f.backdrop || f.symbol) {
      const name = (await options(env,"nft")).find((n) => shortName(n) === k);
      if (!name) return json({ error: "not found" }, 404);
      const rates = await kvJson(env, "rates", null);
      return json({ ...(await seriesFiltered(env, name, period, now, f)), limited, rate: rates?.gram_rub > 0 && rates?.star_rub > 0 ? rates.gram_rub / rates.star_rub : null });
    }
    const out = await series(env, k, period, now);
    const first = await env.DB.prepare("SELECT min(day) AS d FROM daily WHERE k=?").bind(k).first();
    const rates = await kvJson(env, "rates", null);
    return json({ ...out, limited, since_day: first?.d ?? null, rate: rates?.gram_rub > 0 && rates?.star_rub > 0 ? rates.gram_rub / rates.star_rub : null });
  }
  return json({ error: "not found" }, 404);
}

// Backdrop colours (centre, edge) from the public changes.tg list; cached for a day in kv and in memory.
let bdMem = null;
export async function backdropColors(env, now = Date.now()) {
  if (bdMem && now - bdMem.at < 86400e3) return bdMem.map;
  const saved = await kvJson(env, "bd_colors", null);
  if (saved && now - saved.at < 86400e3) return (bdMem = saved).map;
  const hex = (c) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : null);
  try {
    const r = await fetch("https://cdn.changes.tg/gifts/backdrops.json");
    if (!r.ok) throw new Error(String(r.status));
    const map = {};
    for (const b of await r.json()) { const c = hex(b?.hex?.centerColor), e = hex(b?.hex?.edgeColor); if (b?.name && c && e) map[String(b.name).slice(0, 80)] = [c, e]; }
    bdMem = { at: now, map };
    await kvSetJson(env, "bd_colors", bdMem).catch(() => {});
    return map;
  } catch {
    bdMem = { at: now - 86400e3 + 3600e3, map: saved?.map ?? {} };     // retry in an hour
    return bdMem.map;
  }
}
